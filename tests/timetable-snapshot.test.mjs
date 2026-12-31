import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  resolveTimetableStatus,
  buildSnapshotRow,
  classifyParse,
  SNAPSHOT_COLUMNS,
  SNAPSHOT_INSERT_SQL,
  TIMETABLE_REQUEST_BODY,
  TIMETABLE_MAX_AGE_DAYS,
} from '../lib/timetable-store.ts';
import {fetchAndParseTimetable} from '../lib/timetable-source.ts';

const FIRST_TERM = 'الفصل الدراسي الاول 2026 / 2027';
const SECOND_TERM = 'الفصل الدراسي الثاني 2026 / 2027';
const NOW = '2026-12-31T12:00:00.000Z';
const FRESH = '2026-12-31T10:00:00.000Z';
const OLD = '2026-12-20T10:00:00.000Z'; // 11 days before NOW

function makeParse(overrides = {}) {
  return {
    termLabel: FIRST_TERM,
    retrievedAt: FRESH,
    sourceUrl: 'https://example.test/results',
    requestMethod: 'POST',
    sourceSha256: 'sha',
    courses: [{
      code: '102152', nameAr: 'فقه',
      sections: [{courseCode: '102152', number: '1', credits: 3, notes: 'وجاهي', extra: '', closure: 'not_marked_closed',
        meetings: [{daysRaw: 'حد', startRaw: '8.00 AM', endRaw: '9.00 AM', instructor: 'د', room: '101', rowNumber: 1}]}],
    }],
    dataRowCount: 1, parsedRowCount: 1, unrecognizedRows: [], issues: [], warnings: [],
    validForRefresh: true, coverage: 'full',
    summaryTotal: 1, summaryMatched: true,
    ...overrides,
  };
}

function makeRow(overrides = {}) {
  const parse = overrides.parse === undefined ? makeParse() : overrides.parse;
  const parseStatus = overrides.parse_status
    ?? (parse === null ? 'parse_error' : parse.coverage === 'partial' ? 'partial' : parse.validForRefresh ? 'valid' : 'invalid');
  const row = {
    id: 'snap-1',
    term_label: parse?.termLabel ?? FIRST_TERM,
    term_kind: 'first',
    retrieved_at: parse?.retrievedAt ?? FRESH,
    created_at: FRESH,
    source_main_url: 'main', source_results_url: 'results', request_method: 'POST', request_body: TIMETABLE_REQUEST_BODY,
    source_sha256: 'abcdef1234567890', raw_html_r2_key: null, raw_html_bytes: null,
    parse_status: parseStatus,
    valid_for_refresh: parse?.validForRefresh ? 1 : 0,
    coverage: parse?.coverage ?? null,
    data_row_count: parse?.dataRowCount ?? 0,
    parsed_row_count: parse?.parsedRowCount ?? 0,
    quarantined_row_count: parse?.unrecognizedRows?.length ?? 0,
    missing_code_row_count: parse?.missingCodeRowCount ?? 0,
    course_count: parse?.courses?.length ?? 0,
    section_count: parse?.courses?.reduce((n, c) => n + c.sections.length, 0) ?? 0,
    meeting_count: parse?.courses?.reduce((n, c) => n + c.sections.reduce((m, s) => m + s.meetings.length, 0), 0) ?? 0,
    summary_total: parse?.summaryTotal ?? null,
    summary_matched: parse?.summaryMatched == null ? null : (parse.summaryMatched ? 1 : 0),
    normalized_json: parse ? JSON.stringify(parse) : null,
    coverage_json: null, source_audit_json: null,
    issues_json: JSON.stringify(parse?.issues ?? []), warnings_json: JSON.stringify(parse?.warnings ?? []),
    error_code: null, error_message: null,
  };
  delete overrides.parse;
  return {...row, ...overrides};
}

test('status matrix: no snapshot, parse error, invalid and empty', () => {
  assert.equal(resolveTimetableStatus({latestRow: null, now: NOW}).status, 'no_snapshot');

  const parseError = makeRow({id: 'bad', parse: null, parse_status: 'parse_error', valid_for_refresh: 0, error_code: 'results_fetch_failed'});
  const pe = resolveTimetableStatus({latestRow: parseError, latestUsableRow: null, now: NOW});
  assert.equal(pe.status, 'parse_error');
  assert.equal(pe.snapshot.id, 'bad');
  assert.equal(pe.parse, null);
  assert.ok(pe.reasons.includes('results_fetch_failed'));

  const invalid = makeRow({id: 'inv', parse: makeParse({validForRefresh: false, coverage: 'invalid', issues: ['bad header']}), parse_status: 'invalid', valid_for_refresh: 0});
  const iv = resolveTimetableStatus({latestRow: invalid, latestUsableRow: null, now: NOW});
  assert.equal(iv.status, 'invalid');
  assert.equal(iv.parse, null);

  const empty = makeRow({parse: makeParse({courses: [], parsedRowCount: 0, dataRowCount: 12, coverage: 'partial'})});
  const em = resolveTimetableStatus({latestRow: empty, now: NOW});
  assert.equal(em.status, 'empty');
  assert.equal(em.parse.courses.length, 0);
});

test('status matrix: fresh ok and honest partial coverage', () => {
  const ok = resolveTimetableStatus({latestRow: makeRow(), now: NOW});
  assert.equal(ok.status, 'ok');
  assert.equal(ok.parse.courses.length, 1);
  assert.equal(ok.snapshot.ageDays, 0);
  assert.equal(ok.snapshot.sourceSha256Prefix, 'abcdef123456');

  const partialParse = makeParse({
    coverage: 'partial', dataRowCount: 12, parsedRowCount: 7, missingCodeRowCount: 5,
    unrecognizedRows: Array.from({length: 5}, (_, i) => ({rowNumber: i + 1, reason: 'x', cells: []})),
  });
  const partial = resolveTimetableStatus({latestRow: makeRow({parse: partialParse}), now: NOW});
  assert.equal(partial.status, 'partial');
  assert.equal(partial.snapshot.counts.quarantinedRows, 5);
  assert.equal(partial.snapshot.counts.missingCodeRows, 5);
  assert.ok(partial.reasons.includes('timetable_partial_coverage'));
});

test('staleness uses the 7-day window and withholds sections', () => {
  const staleRow = makeRow({retrieved_at: OLD, parse: makeParse({retrievedAt: OLD})});
  const stale = resolveTimetableStatus({latestRow: staleRow, now: NOW});
  assert.equal(stale.status, 'stale');
  assert.ok(stale.reasons.includes('timetable_snapshot_stale'));
  assert.equal(stale.parse, null, 'stale sections are not served as current');
  assert.equal(stale.snapshot.ageDays, 11);

  const futureRow = makeRow({retrieved_at: '2027-01-05T00:00:00.000Z', parse: makeParse({retrievedAt: '2027-01-05T00:00:00.000Z'})});
  assert.equal(resolveTimetableStatus({latestRow: futureRow, now: NOW}).status, 'stale');
});

test('real current date: the committed 2026-10-26 fixture is stale today; a just-retrieved row is fresh', () => {
  const realNow = new Date();
  const oldFixture = makeRow({
    retrieved_at: '2026-10-26T16:08:19.342Z',
    parse: makeParse({retrievedAt: '2026-10-26T16:08:19.342Z'}),
  });
  const oldStatus = resolveTimetableStatus({latestRow: oldFixture, now: realNow});
  assert.equal(oldStatus.status, 'stale');

  const freshIso = new Date(realNow.getTime() - 60 * 60 * 1000).toISOString();
  const fresh = makeRow({retrieved_at: freshIso, parse: makeParse({retrievedAt: freshIso})});
  assert.equal(resolveTimetableStatus({latestRow: fresh, now: realNow}).status, 'ok');
});

test('term rollover: wrong semester/label is term_mismatch and sections are withheld', () => {
  const firstRow = makeRow();
  const bySemester = resolveTimetableStatus({latestRow: firstRow, now: NOW, expectedSemester: 'second'});
  assert.equal(bySemester.status, 'term_mismatch');
  assert.ok(bySemester.reasons.includes('semester_type_mismatch'));
  assert.equal(bySemester.parse, null);

  const byLabel = resolveTimetableStatus({latestRow: firstRow, now: NOW, expectedTermLabel: SECOND_TERM});
  assert.equal(byLabel.status, 'term_mismatch');
  assert.ok(byLabel.reasons.includes('academic_term_mismatch'));

  const matching = resolveTimetableStatus({latestRow: firstRow, now: NOW, expectedSemester: 'first', expectedTermLabel: FIRST_TERM});
  assert.equal(matching.status, 'ok');
});

test('a failed refresh leaves the prior good snapshot servable and reports the failure', () => {
  const prior = makeRow({id: 'good-old', retrieved_at: FRESH, parse: makeParse({retrievedAt: FRESH})});
  const failed = makeRow({id: 'failed-new', parse: null, parse_status: 'parse_error', valid_for_refresh: 0, retrieved_at: NOW, error_code: 'results_http_500'});
  const status = resolveTimetableStatus({latestRow: failed, latestUsableRow: prior, now: NOW});
  assert.equal(status.status, 'ok');
  assert.equal(status.snapshot.id, 'good-old');
  assert.ok(status.reasons.includes('latest_refresh_failed'));
  assert.ok(status.reasons.includes('results_http_500'));
  assert.ok(status.parse, 'prior snapshot sections remain available');

  // If the prior snapshot is also stale, staleness still wins over the refresh warning.
  const stalePrior = makeRow({id: 'good-stale', retrieved_at: OLD, parse: makeParse({retrievedAt: OLD})});
  const staleStatus = resolveTimetableStatus({latestRow: failed, latestUsableRow: stalePrior, now: NOW});
  assert.equal(staleStatus.status, 'stale');
  assert.equal(staleStatus.snapshot.id, 'good-stale');
});

test('buildSnapshotRow produces a bindable row matching the insert SQL columns', () => {
  const row = buildSnapshotRow({termLabel: FIRST_TERM, retrievedAt: FRESH, sourceSha256: 'sha256hex', parse: makeParse(), parseStatus: 'valid'});
  for (const column of SNAPSHOT_COLUMNS) assert.ok(column in row, `missing column ${column}`);
  const placeholders = SNAPSHOT_INSERT_SQL.match(/\?/g).length;
  assert.equal(placeholders, SNAPSHOT_COLUMNS.length);
  assert.equal(row.term_kind, 'first');
  assert.equal(row.valid_for_refresh, 1);
  assert.equal(row.course_count, 1);
  assert.equal(row.section_count, 1);
  assert.equal(row.meeting_count, 1);
  assert.equal(typeof row.normalized_json, 'string');
  assert.equal(JSON.parse(row.normalized_json).courses[0].code, '102152');

  const failureRow = buildSnapshotRow({termLabel: null, retrievedAt: NOW, sourceSha256: null, parse: null, parseStatus: 'parse_error', errorCode: 'results_fetch_failed', errorMessage: 'boom'});
  assert.equal(failureRow.parse_status, 'parse_error');
  assert.equal(failureRow.valid_for_refresh, 0);
  assert.equal(failureRow.normalized_json, null);
  assert.equal(failureRow.error_code, 'results_fetch_failed');
});

test('classifyParse maps parser outcomes to storage statuses', () => {
  assert.equal(classifyParse(null), 'parse_error');
  assert.equal(classifyParse(makeParse({validForRefresh: false})), 'invalid');
  assert.equal(classifyParse(makeParse({coverage: 'partial'})), 'partial');
  assert.equal(classifyParse(makeParse({coverage: 'full'})), 'valid');
});

test('migration is additive and creates the two timetable tables without touching curriculum', () => {
  const sql = readFileSync(new URL('../d1/migrations/0001_timetable_snapshots.sql', import.meta.url), 'utf8');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS timetable_snapshots/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS timetable_refresh_runs/);
  assert.match(sql, /source_sha256/);
  assert.match(sql, /quarantined_row_count/);
  assert.match(sql, /term_label/);
  assert.doesNotMatch(sql, /DROP\s+TABLE/i);
  assert.doesNotMatch(sql, /ALTER\s+TABLE/i);
  assert.doesNotMatch(sql, /DELETE\s+FROM/i);
  // Only executable statements are checked: header comments may explain separation.
  const executable = sql.split('\n').filter(line => !line.trimStart().startsWith('--')).join('\n');
  assert.doesNotMatch(executable, /curriculum_courses|student_course_state|curriculum_versions/);
});

test('fetch source performs exactly one GET and one POST with the safe contract', async () => {
  const mainHtml = '<html><head><title>الفصل الدراسي الثاني 2026 / 2027</title></head><body></body></html>';
  const resultsHtml = `<table id="REDANDBLACK"><thead><tr>
    <th>رقم المادة</th><th>اسم المادة</th><th>الشعبة</th><th>س معتمدة</th><th colspan="2">الوقت</th><th>الايام</th><th>مدرس المادة</th><th>القاعة</th><th>ملاحظات</th><th></th>
  </tr></thead><tbody>
    <tr><th scope="row">102152</th><td>فقه</td><td>1</td><td>3</td><td>10.00 AM</td><td>11.30 AM</td><td>ثن ربع</td><td>د</td><td>233غز</td><td>وجاهي</td><td></td></tr>
  </tbody><tfoot><tr><td colspan="11">المجموع = 1</td></tr></tfoot></table>`;

  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({url: String(url), method: init.method || 'GET', body: init.body, headers: init.headers});
    if (String(url).includes('mat_program_main.jsp')) return new Response(mainHtml, {status: 200, headers: {'content-type': 'text/html'}});
    return new Response(resultsHtml, {status: 200, headers: {'content-type': 'text/html'}});
  };

  const outcome = await fetchAndParseTimetable({now: NOW, fetchImpl});
  assert.equal(calls.length, 2);
  assert.equal(calls[0].method, 'GET');
  assert.ok(calls[0].url.endsWith('mat_program_main.jsp'));
  assert.equal(calls[1].method, 'POST');
  assert.ok(calls[1].url.endsWith('mat_program_hash_all.jsp'));
  assert.equal(calls[1].body, TIMETABLE_REQUEST_BODY);
  const headerValue = (headers, name) => headers[name]
    ?? headers[Object.keys(headers).find(key => key.toLowerCase() === name.toLowerCase())];
  assert.match(headerValue(calls[1].headers, 'content-type'), /application\/x-www-form-urlencoded/);
  assert.ok(headerValue(calls[1].headers, 'referer').includes('mat_program_main.jsp'));
  assert.equal(outcome.termLabel, 'الفصل الدراسي الثاني 2026 / 2027');
  assert.equal(outcome.parseStatus, 'valid');
  assert.equal(outcome.parse.courses.length, 1);
  assert.ok(outcome.sourceSha256);
  assert.equal(outcome.row.parse_status, 'valid');
  assert.equal(TIMETABLE_MAX_AGE_DAYS, 7);
});

test('fetch source records upstream failure honestly without fabricating rows', async () => {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({url: String(url), method: init.method || 'GET'});
    if (String(url).includes('mat_program_main.jsp')) return new Response('main', {status: 200});
    return new Response('error', {status: 500});
  };
  const outcome = await fetchAndParseTimetable({now: NOW, fetchImpl});
  assert.equal(calls.length, 2, 'still exactly one GET and one POST');
  assert.equal(outcome.ok, false);
  assert.equal(outcome.resultsStatus, 500);
  assert.equal(outcome.errorCode, 'results_http_500');
  assert.equal(outcome.parse, null);
  assert.equal(outcome.row.parse_status, 'parse_error');
  assert.equal(outcome.row.course_count, 0);
});
