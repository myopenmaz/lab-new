import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  generatePasswordResetToken,
  hashPasswordResetToken,
  isPasswordResetTokenUsable,
  isValidPasswordResetTokenFormat,
  normalizeResetEmail,
  passwordResetExpiry,
  PASSWORD_RESET_TTL_MS
} from '../lib/password-reset.ts';
import {clientAdminAccount} from '../lib/client-account.ts';
import {effectivePasswordHash} from '../lib/primary-admin.ts';
import {isSameOriginRequest,usernameLookupVariants,usernameMatches} from '../lib/request-security.ts';

function read(path) {
  return readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
}

test('reset token generation: 32-byte base64url, hash is 64-hex SHA-256 and differs from token', () => {
  const token = generatePasswordResetToken();
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  assert.ok(isValidPasswordResetTokenFormat(token));
  const hash = hashPasswordResetToken(token);
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.notEqual(hash, token);
  assert.equal(hashPasswordResetToken(token), hash);
  assert.notEqual(generatePasswordResetToken(), token);
});

test('reset token format validation rejects malformed tokens', () => {
  assert.equal(isValidPasswordResetTokenFormat('short'), false);
  assert.equal(isValidPasswordResetTokenFormat(''), false);
  assert.equal(isValidPasswordResetTokenFormat(null), false);
  assert.equal(isValidPasswordResetTokenFormat(`%${'a'.repeat(42)}`), false);
});

test('reset token expiry is 30 minutes and usability honors expiry/single-use', () => {
  const now = new Date('2026-12-31T00:00:00Z');
  const expiry = passwordResetExpiry(now);
  assert.equal(expiry.getTime() - now.getTime(), PASSWORD_RESET_TTL_MS);
  assert.equal(PASSWORD_RESET_TTL_MS, 30 * 60 * 1000);
  assert.equal(isPasswordResetTokenUsable({expires_at: expiry.toISOString(), used_at: null}, now), true);
  assert.equal(isPasswordResetTokenUsable({expires_at: new Date(now.getTime() - 1000).toISOString(), used_at: null}, now), false);
  assert.equal(isPasswordResetTokenUsable({expires_at: expiry.toISOString(), used_at: now.toISOString()}, now), false);
  assert.equal(isPasswordResetTokenUsable(null, now), false);
});

test('reset email normalization trims and lower-cases', () => {
  assert.equal(normalizeResetEmail('  Student@Example.COM '), 'student@example.com');
});

test('primary-admin fallback removed: D1 password_hash is the sole authority', () => {
  const source = read('lib/primary-admin.ts');
  assert.ok(!source.includes('PRIMARY_ADMIN_INITIAL_PASSWORD_HASH'));
  assert.ok(!/scrypt\$[0-9a-f]+\$[0-9a-f]+/.test(source));
  assert.equal(effectivePasswordHash({username: 'BIGMAZ', role: 'primary_admin'}), '');
  assert.equal(effectivePasswordHash({username: 'BIGMAZ', role: 'primary_admin', password_hash: 'scrypt$x$y'}), 'scrypt$x$y');
});

test('safe client projection drops password_hash', () => {
  const safe = clientAdminAccount({id: '1', username: 'BIGMAZ', display_name: 'Big', member_code: 'CBC-0001', role: 'primary_admin', active: true, archived_at: null, must_change_password: true, password_hash: 'scrypt$secret$secret', university_id: 'u1'});
  assert.ok(!('password_hash' in safe));
  assert.ok(!('university_id' in safe));
  assert.equal(safe.username, 'BIGMAZ');
  assert.equal(safe.must_change_password, true);
});

test('team pages sanitize the member prop via clientAdminAccount', () => {
  for (const page of ['app/team/materials/page.tsx', 'app/team/materials/[id]/page.tsx', 'app/team/reports/page.tsx', 'app/team/search-insights/page.tsx']) {
    const source = read(page);
    assert.ok(source.includes('clientAdminAccount(admin.admin_users)'), `${page} uses safe projection`);
    assert.ok(!source.includes('member={admin.admin_users}'), `${page} must not pass the raw admin_users row`);
  }
});

test('admin login uses exact case-normalized lookup (no ILIKE wildcards)', () => {
  const login = read('app/api/auth/login/route.ts');
  assert.ok(!login.includes('.ilike('), 'no ilike username lookup');
  assert.ok(login.includes('usernameLookupVariants(username)'));
  assert.ok(login.includes('usernameMatches(candidate.username,username)'));
  assert.ok(login.includes('matches.length===1'), 'ambiguous matches fail closed');
  assert.deepEqual(usernameLookupVariants('BigMaz'), ['BigMaz', 'bigmaz', 'BIGMAZ']);
  assert.equal(usernameMatches('BIGMAZ', 'bigmaz'), true);
  assert.equal(usernameMatches('cbc_123', 'cbcX123'), false);
});

test('origin helper allows missing Origin and rejects mismatched Origin', () => {
  const same = new Request('https://lab.example/api/x', {headers: {origin: 'https://lab.example'}});
  const cross = new Request('https://lab.example/api/x', {headers: {origin: 'https://evil.example'}});
  const none = new Request('https://lab.example/api/x');
  assert.equal(isSameOriginRequest(same), true);
  assert.equal(isSameOriginRequest(cross), false);
  assert.equal(isSameOriginRequest(none), true);
});

test('forced password-change gate is enforced on raw-currentAdmin endpoints', () => {
  for (const route of [
    'app/api/admin/site-settings/route.ts',
    'app/api/admin/presence/route.ts',
    'app/api/admin/activity/route.ts',
    'app/api/presence/route.ts',
    'app/api/resources/[id]/community/route.ts',
    'app/api/auth/change-password/route.ts'
  ]) {
    assert.ok(read(route).includes('passwordChangeRequired'), `${route} enforces must_change_password`);
  }
  assert.ok(read('lib/auth.ts').includes('export function passwordChangeRequired'));
});

test('change-password revokes other sessions and rotates the current cookie', () => {
  const route = read('app/api/auth/change-password/route.ts');
  assert.ok(route.includes('revokeAdminSessions(userId'));
  assert.ok(route.includes('issueAdminSession(userId)'));
  assert.ok(route.includes("cookies.set('cbc_admin_token',token"));
  assert.ok(route.includes('maxAge'));
  assert.ok(route.includes("consumeRateLimit('admin-change-password"));
  assert.ok(route.includes('isSameOriginRequest(req)'));
});

test('privileged elevation/deletion in admin users is primary-admin only', () => {
  const users = read('app/api/admin/users/route.ts');
  assert.ok(users.includes('PRIVILEGED_ROLES'));
  assert.ok(users.includes("body.action==='reset_password'") || users.includes('"reset_password"') || users.includes("'reset_password'"));
  assert.match(users, /PRIVILEGED_ROLES\.includes\(role\)&&admin\.admin_users\.role!=='primary_admin'|'leader','co_leader'/);
  assert.match(users, /PRIVILEGED_ROLES\.includes\(String\(target\.role\)\)&&admin\.admin_users\.role!=='primary_admin'/);
  assert.ok(users.includes('guardMutation'));
});

test('reset request: generic response, rate-limited fail-closed, no token when mail unconfigured', () => {
  const route = read('app/api/student-auth/password-reset/request/route.ts');
  assert.ok(route.includes("consumeRateLimit('student-password-reset-ip'"));
  assert.ok(route.includes("consumeRateLimit('student-password-reset-email'"));
  assert.ok(route.includes(',true)'), 'rate limits are fail-closed');
  assert.ok(route.includes('passwordResetEmailStatus()'));
  assert.ok(route.includes('genericOk()'));
  assert.ok(route.includes('invalidatePasswordResetTokenByHash'));
  assert.ok(!/NextResponse\.json\(\{[^}]*token/.test(route), 'token never returned in API response');
  assert.ok(route.includes("headers:{'Cache-Control':'no-store'}"));
});

test('reset confirm: atomic single-use consume, scrypt update, session revocation, no-store', () => {
  const route = read('app/api/student-auth/password-reset/confirm/route.ts');
  assert.ok(route.includes('consumePasswordResetToken(token)'));
  assert.ok(route.includes('hashPassword(password)'));
  assert.ok(route.includes('revokeStudentSessions(String(student.id))'));
  assert.ok(route.includes('password.length<8||password.length>128'));
  assert.ok(route.includes("consumeRateLimit('student-password-reset-confirm-ip'"));
  assert.ok(!/NextResponse\.json\(\{[^}]*token/.test(route), 'token never returned in API response');
  const lib = read('lib/password-reset.ts');
  assert.ok(lib.includes(".is('used_at',null)"), 'consume predicate requires unused token');
  assert.ok(lib.includes(".gt('expires_at',nowIso)"), 'consume predicate requires unexpired token');
  assert.ok(lib.includes("createHash('sha256')"));
});

test('email boundary reports unconfigured instead of claiming a send', () => {
  const email = read('lib/email.ts');
  assert.ok(email.includes('passwordResetEmailStatus'));
  assert.ok(email.includes('EMAIL_FROM'));
  assert.ok(email.includes('binding EMAIL is not configured'));
  assert.ok(email.includes('env.EMAIL.send'));
  assert.ok(!email.includes('console.log'));
});

test('schema and migration define password_reset_tokens with hashed single-use tokens', () => {
  for (const file of ['d1/schema.sql', 'd1/migrations/20261231_password_reset_tokens.sql']) {
    const sql = read(file);
    assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS password_reset_tokens'), file);
    assert.ok(sql.includes('token_hash TEXT NOT NULL UNIQUE CHECK(length(token_hash) = 64)'), file);
    assert.ok(sql.includes('student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE'), file);
    assert.ok(sql.includes('used_at'), file);
    assert.ok(sql.includes('expires_at'), file);
  }
});

test('BIGMAZ provisioning script: hidden TTY prompt, LAB guard, no argv password', () => {
  const script = read('scripts/provision-primary-admin.mjs');
  assert.ok(script.includes('setRawMode(true)'), 'non-echoing hidden TTY prompt');
  assert.ok(!script.includes('process.argv[2]'), 'password never read from argv');
  assert.ok(script.includes("CLOUDFLARE_API_TOKEN"));
  assert.ok(script.includes('ea606c8df99a64c9e4cecd5f9a5dc021'), 'LAB account guard');
  assert.ok(script.includes("username = ? AND role = ?"), 'updates only the BIGMAZ primary_admin row');
  assert.ok(script.includes('must_change_password = 1'));
  assert.ok(script.includes('DELETE FROM admin_sessions WHERE user_id = ?'));
  assert.ok(script.includes("crypto.scryptSync(password, salt, 64)"));
  assert.ok(script.includes('MIN_PASSWORD_LENGTH = 12') || script.includes('>=12') || script.includes('< MIN_PASSWORD_LENGTH'));
});
