#!/usr/bin/env node
// One-time BIGMAZ primary-admin provisioning for the LAB D1 database.
//
// Prompts for a new password with a non-echoing hidden TTY prompt (the
// password is never accepted via argv, never written to a file/log, and
// never printed), hashes it with the app's scrypt scheme
// (scrypt$<saltHex>$<hashHex>, 16-byte salt, 64-byte key — see
// lib/password.ts), and updates ONLY the BIGMAZ primary_admin row in LAB
// D1 through the Cloudflare REST API. Existing admin sessions for BIGMAZ
// are revoked and must_change_password is set so the first login forces a
// password change.
//
// Required environment:
//   CLOUDFLARE_API_TOKEN     token with D1 edit permission on the LAB account
//   CLOUDFLARE_ACCOUNT_ID    must be the LAB account (see guard below)
// Optional:
//   CLOUDFLARE_D1_DATABASE_ID  defaults to the LAB database in wrangler.jsonc
//
// Usage (interactive; run it yourself — do not pass a password on the
// command line):
//   CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=ea606c8df99a64c9e4cecd5f9a5dc021 \
//     node scripts/provision-primary-admin.mjs

import crypto from 'node:crypto';
import process from 'node:process';

const LAB_ACCOUNT_ID = 'ea606c8df99a64c9e4cecd5f9a5dc021';
const LAB_DATABASE_ID = '97908ebe-729d-4594-9ed4-6de0b38ca078';
const PRIMARY_ADMIN_USERNAME = 'BIGMAZ';
const PRIMARY_ADMIN_ROLE = 'primary_admin';
const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 256;

function fail(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

// Non-echoing TTY prompt: stdin is put in raw mode and typed characters are
// consumed without being echoed or stored anywhere except memory.
function promptHidden(label) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') {
      reject(new Error('an interactive TTY is required'));
      return;
    }
    process.stdout.write(label);
    const wasRaw = process.stdin.isRaw;
    process.stdin.setRawMode(true);
    process.stdin.resume();
    let value = '';
    const cleanup = () => {
      process.stdin.setRawMode(wasRaw);
      process.stdin.pause();
      process.stdin.removeListener('data', onData);
    };
    const onData = (chunk) => {
      const text = chunk.toString('utf8');
      for (const ch of text) {
        if (ch === '\r' || ch === '\n') {
          cleanup();
          process.stdout.write('\n');
          resolve(value);
          return;
        }
        if (ch === '\u0003') { // Ctrl-C
          cleanup();
          process.stdout.write('\n');
          reject(new Error('aborted'));
          return;
        }
        if (ch === '\u007f' || ch === '\b') {
          value = value.slice(0, -1);
          continue;
        }
        if (ch >= ' ') value += ch;
      }
    };
    process.stdin.on('data', onData);
  });
}

async function d1Query(accountId, databaseId, token, sql, params = []) {
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/query`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ sql, params })
    }
  );
  let payload;
  try {
    payload = await res.json();
  } catch {
    fail(`Cloudflare API returned HTTP ${res.status} with an unreadable body`);
  }
  if (!res.ok || payload?.success !== true) {
    const codes = (payload?.errors || []).map((e) => e?.code).filter(Boolean).join(',');
    fail(`Cloudflare D1 request failed (HTTP ${res.status}${codes ? `, codes ${codes}` : ''})`);
  }
  return payload.result?.[0];
}

async function main() {
  if (process.argv.length > 2) {
    fail('no arguments are accepted; the password is prompted for interactively');
  }
  const token = process.env.CLOUDFLARE_API_TOKEN;
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  if (!token) fail('CLOUDFLARE_API_TOKEN is required');
  if (!accountId) fail('CLOUDFLARE_ACCOUNT_ID is required');
  if (accountId !== LAB_ACCOUNT_ID) {
    fail('refusing to run against a non-LAB Cloudflare account');
  }
  const databaseId = process.env.CLOUDFLARE_D1_DATABASE_ID || LAB_DATABASE_ID;

  let password;
  let confirmation;
  try {
    password = await promptHidden('New BIGMAZ password (hidden): ');
    confirmation = await promptHidden('Confirm new password (hidden): ');
  } catch (error) {
    fail(error?.message === 'aborted' ? 'aborted' : 'interactive TTY required (hidden prompt unavailable)');
  }
  if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    fail(`password must be ${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} characters`);
  }
  if (password !== confirmation) fail('passwords do not match');
  confirmation = null;

  const salt = crypto.randomBytes(16).toString('hex');
  const hashHex = crypto.scryptSync(password, salt, 64).toString('hex');
  const passwordHash = `scrypt$${salt}$${hashHex}`;
  password = null;

  const found = await d1Query(
    accountId, databaseId, token,
    `SELECT id FROM admin_users WHERE username = ? AND role = ?`,
    [PRIMARY_ADMIN_USERNAME, PRIMARY_ADMIN_ROLE]
  );
  const rows = found?.results || [];
  if (rows.length !== 1) fail('expected exactly one BIGMAZ primary_admin row; refusing to continue');
  const primaryAdminId = String(rows[0].id);

  const nowIso = new Date().toISOString();
  const updated = await d1Query(
    accountId, databaseId, token,
    `UPDATE admin_users
       SET password_hash = ?,
           must_change_password = 1,
           temporary_password_issued_at = ?,
           password_changed_at = NULL
     WHERE id = ? AND username = ? AND role = ?`,
    [passwordHash, nowIso, primaryAdminId, PRIMARY_ADMIN_USERNAME, PRIMARY_ADMIN_ROLE]
  );
  const changes = Number(updated?.meta?.changes ?? -1);
  if (changes !== 1) fail(`expected exactly 1 updated row, got ${changes}`);

  const revoked = await d1Query(
    accountId, databaseId, token,
    `DELETE FROM admin_sessions WHERE user_id = ?`,
    [primaryAdminId]
  );
  const revokedCount = Number(revoked?.meta?.changes ?? 0);

  const verify = await d1Query(
    accountId, databaseId, token,
    `SELECT must_change_password, password_hash IS NOT NULL AS has_hash
       FROM admin_users WHERE id = ? AND username = ? AND role = ?`,
    [primaryAdminId, PRIMARY_ADMIN_USERNAME, PRIMARY_ADMIN_ROLE]
  );
  const row = verify?.results?.[0];
  if (!row || Number(row.must_change_password) !== 1 || !row.has_hash) {
    fail('verification failed after update');
  }

  console.log(`BIGMAZ primary admin provisioned in LAB D1 (rows updated: ${changes}, sessions revoked: ${revokedCount}, must_change_password: 1).`);
}

main().catch(() => fail('provisioning failed'));
