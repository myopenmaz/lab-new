#!/usr/bin/env -S node --experimental-strip-types
/**
 * Manual, on-demand AABU timetable refresh for the CBC LAB.
 *
 * Safety contract (same as lib/timetable-source.ts):
 *  - Exactly one GET of mat_program_main.jsp (term label) and one POST of
 *    mat_program_hash_all.jsp with excel_flg=1&fac_no_list=0&sec_no_list=0.
 *  - The JSP storage action (the excel flag set to 2) is never sent.
 *  - No cookies or credentials are stored; this is read-only against AABU.
 *  - Snapshot rows are immutable and additive; a failed refresh never deletes or
 *    overwrites prior snapshots.
 *
 * Usage:
 *   node scripts/refresh-aabu-timetable.mjs                 # fetch + parse + report (dry run)
 *   node scripts/refresh-aabu-timetable.mjs --save-raw ./tmp # also save raw HTML for audit
 *   node scripts/refresh-aabu-timetable.mjs --out row.json  # write the D1 row payload
 *   node scripts/refresh-aabu-timetable.mjs --apply         # insert into LAB D1 over HTTP
 *
 * --apply requires CLOUDFLARE_API_TOKEN (or CF_API_TOKEN) with D1 write access,
 * and optionally CF_ACCOUNT_ID / CF_D1_DATABASE_ID (defaults are read from
 * wrangler.jsonc). This script never deploys and never touches Production.
 */
import {mkdirSync, writeFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');

const {fetchAndParseTimetable} = await import('../lib/timetable-source.ts');
const {SNAPSHOT_INSERT_SQL, SNAPSHOT_COLUMNS} = await import('../lib/timetable-store.ts');

function parseArgs(argv) {
  const args = {apply: false, saveRaw: null, out: null, account: null, database: null, help: false};
  for (let i = 2; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--apply') args.apply = true;
    else if (token === '--help' || token === '-h') args.help = true;
    else if (token === '--save-raw') args.saveRaw = argv[++i];
    else if (token === '--out') args.out = argv[++i];
    else if (token === '--account') args.account = argv[++i];
    else if (token === '--database') args.database = argv[++i];
  }
  return args;
}

function readWranglerIds() {
  try {
    const raw = readFileSync(resolve(ROOT, 'wrangler.jsonc'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:])\/\/.*$/gm, '$1');
    const config = JSON.parse(raw);
    const d1 = Array.isArray(config.d1_databases) ? config.d1_databases[0] : null;
    return {accountId: config.account_id ?? null, databaseId: d1?.database_id ?? null, databaseName: d1?.database_name ?? null};
  } catch {
    return {accountId: null, databaseId: null, databaseName: null};
  }
}

function printSummary(outcome) {
  const row = outcome.row || {};
  const line = (label, value) => console.log(`  ${label}: ${value}`);
  console.log('AABU timetable refresh (read-only, one GET + one POST)');
  line('retrievedAt', outcome.retrievedAt);
  line('termLabel', outcome.termLabel ?? '(not extracted)');
  line('termKind', row.term_kind);
  line('main HTTP', outcome.mainStatus ?? 'network error');
  line('results HTTP', outcome.resultsStatus ?? 'network error');
  line('sha256', outcome.sourceSha256 ? `${outcome.sourceSha256.slice(0, 16)}…` : '(none)');
  line('parseStatus', outcome.parseStatus);
  if (outcome.parse) {
    line('data rows', outcome.parse.dataRowCount);
    line('parsed rows', outcome.parse.parsedRowCount);
    line('quarantined', outcome.parse.unrecognizedRows.length);
    line('missing-code rows', outcome.parse.missingCodeRowCount ?? 0);
    line('courses', outcome.parse.courses.length);
    line('tfoot total', outcome.parse.summaryTotal ?? '(absent)');
    line('tfoot matched', outcome.parse.summaryMatched ?? 'n/a');
    const reasons = outcome.parse.sourceAudit?.quarantinedByReason ?? {};
    if (Object.keys(reasons).length) line('quarantine reasons', JSON.stringify(reasons));
    if (outcome.parse.issues.length) line('issues', outcome.parse.issues.slice(0, 5).join(' | '));
    if (outcome.parse.warnings?.length) line('warnings', outcome.parse.warnings.slice(0, 5).join(' | '));
  }
  if (outcome.errorCode) line('errorCode', outcome.errorCode);
  if (outcome.errorMessage) line('error', outcome.errorMessage);
}

async function applyToD1(outcome, args) {
  const token = process.env.CLOUDFLARE_API_TOKEN || process.env.CF_API_TOKEN;
  if (!token) {
    console.error('--apply requires CLOUDFLARE_API_TOKEN (or CF_API_TOKEN) with D1 write permission.');
    process.exitCode = 2;
    return false;
  }
  const wrangler = readWranglerIds();
  const accountId = args.account || process.env.CF_ACCOUNT_ID || wrangler.accountId;
  const databaseId = args.database || process.env.CF_D1_DATABASE_ID || wrangler.databaseId;
  if (!accountId || !databaseId) {
    console.error('Could not resolve CF account/database id. Pass --account and --database or set CF_ACCOUNT_ID/CF_D1_DATABASE_ID.');
    process.exitCode = 2;
    return false;
  }
  const params = SNAPSHOT_COLUMNS.map(column => outcome.row[column] ?? null);
  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/query`,
    {
      method: 'POST',
      headers: {Authorization: `Bearer ${token}`, 'Content-Type': 'application/json'},
      body: JSON.stringify({sql: SNAPSHOT_INSERT_SQL, params}),
    },
  );
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.success === false) {
    console.error('D1 insert failed:', response.status, JSON.stringify(payload?.errors ?? payload).slice(0, 800));
    process.exitCode = 1;
    return false;
  }
  console.log(`Applied immutable snapshot row ${outcome.row.id} to D1 ${wrangler.databaseName ?? databaseId}.`);
  return true;
}

export async function main(argv = process.argv) {
  const args = parseArgs(argv);
  if (args.help) {
    console.log('Usage: node scripts/refresh-aabu-timetable.mjs [--apply] [--save-raw DIR] [--out FILE] [--account ID] [--database ID]');
    return;
  }
  const outcome = await fetchAndParseTimetable();
  printSummary(outcome);

  if (args.saveRaw && outcome.rawHtml) {
    mkdirSync(args.saveRaw, {recursive: true});
    const file = resolve(args.saveRaw, `${outcome.sourceSha256}.html`);
    writeFileSync(file, outcome.rawHtml, 'utf8');
    console.log(`Raw HTML saved for audit: ${file}`);
  }
  if (args.out) {
    const file = resolve(process.cwd(), args.out);
    mkdirSync(dirname(file), {recursive: true});
    writeFileSync(file, JSON.stringify(outcome.row, null, 2), 'utf8');
    console.log(`Snapshot row payload written: ${file}`);
  }
  if (args.apply) {
    await applyToD1(outcome, args);
  } else {
    console.log('Dry run only; no database writes. Re-run with --apply (and a D1 token) to store the snapshot.');
  }
  return outcome;
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (invokedDirectly) {
  main().catch(error => {
    console.error('Refresh script failed:', error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
