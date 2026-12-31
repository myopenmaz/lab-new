import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

function read(path) {
  return readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
}

const authRoutes = [
  'app/api/auth/login/route.ts',
  'app/api/auth/logout/route.ts',
  'app/api/resources/upload/route.ts',
  'app/api/resources/multipart/route.ts',
  'app/api/resources/[id]/download/route.ts',
  'app/api/admin/resources/[id]/replace/route.ts',
  'app/api/admin/stats/route.ts',
  'app/api/admin/notifications/route.ts',
  'app/api/team/resources/[id]/pdf/route.ts',
  'app/api/student/resources/[id]/pdf/route.ts'
];

test('login route sets cbc_admin_token cookie with httpOnly: true', async () => {
  const login = read('app/api/auth/login/route.ts');
  assert.ok(login.includes("cookies.set('cbc_admin_token',"), 'sets cbc_admin_token cookie');
  assert.ok(login.includes('httpOnly:true'), 'cookie is httpOnly');
  assert.ok(login.includes("path:'/'"), 'cookie path is /');
});

test('login cookie secure flag is production-conditional and sameSite is lax', async () => {
  const login = read('app/api/auth/login/route.ts');
  assert.ok(login.includes("secure:process.env.NODE_ENV==='production'"), 'secure flag is production-conditional');
  assert.ok(login.includes("sameSite:'lax'"), 'sameSite is lax');
});

test('no committed fallback primary-admin hash in lib/primary-admin.ts (D1 is sole authority)', async () => {
  const admin = read('lib/primary-admin.ts');
  assert.ok(!admin.includes('PRIMARY_ADMIN_INITIAL_PASSWORD_HASH'), 'fallback hash constant removed');
  assert.ok(!/scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}/.test(admin), 'no scrypt hash literal committed');
  assert.ok(admin.includes('user?.password_hash'), 'effectivePasswordHash reads only the D1 password_hash');
});

test('dbAdmin() call sites exist across server routes', async () => {
  let sites = 0;
  for (const route of authRoutes) {
    assert.ok(read(route).includes('dbAdmin'), `${route} uses dbAdmin`);
    sites++;
  }
  assert.equal(sites, authRoutes.length);
});

test('security-rate-limit defaults to failClosed=false (fail-open)', async () => {
  const limit = read('lib/security-rate-limit.ts');
  assert.ok(limit.includes('failClosed=false'), 'default parameter is failClosed=false');
  assert.ok(limit.includes('allowed:!failClosed'), 'error path allows requests (fail-open)');
});

test('next.config.mjs CSP contains unsafe-inline', async () => {
  const config = read('next.config.mjs');
  assert.ok(config.includes("'unsafe-inline'"), 'CSP permits unsafe-inline');
});
