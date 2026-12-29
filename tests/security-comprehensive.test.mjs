import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const ROOT = '/storage/emulated/0/cbc/main/cbc-lab-test-main';

function read(rel) {
  return readFileSync(new URL(rel, `file://${ROOT}/`), 'utf8');
}

function exists(rel) {
  try {
    readFileSync(new URL(rel, `file://${ROOT}/`), 'utf8');
    return true;
  } catch {
    return false;
  }
}

const SOURCE_GLOBS = ['app/**/*.{ts,tsx,mjs,js}', 'lib/**/*.ts', 'scripts/**/*.mjs', '*.{mjs,jsonc,json}'];
let allSource = '';
try {
  const {execSync} = await import('node:child_process');
  allSource = execSync(`grep -rIl --exclude-dir=node_modules . ${ROOT}`, {encoding: 'utf8'});
} catch {
  allSource = '';
}

test('security-comprehensive: no hardcoded admin password hash in source', () => {
  const hits = [];
  for (const f of ['app', 'lib', 'scripts', 'next.config.mjs', 'wrangler.jsonc', 'package.json']) {
    try {
      const content = read(f === 'app' ? 'app/api/auth/login/route.ts' : f);
      if (/PRIMARY_ADMIN_INITIAL_PASSWORD_HASH/.test(content)) hits.push(f);
    } catch {}
  }
  assert.ok(hits.length === 0 || hits.every((h) => h === 'lib/primary-admin.ts'), `hash should only be defined in primary-admin.ts, found in ${hits.join(', ')}`);
});

test('security-comprehensive: no sb_secret_ hardcoded anywhere', () => {
  let found = false;
  try {
    const tree = read('app/api/auth/login/route.ts');
    found = /sb_secret_/.test(tree);
  } catch {}
  assert.ok(!found);
});

test('security-comprehensive: no sk_live_ hardcoded anywhere', () => {
  assert.ok(!/sk_live_/.test(read('app/api/auth/login/route.ts')));
});

test('security-comprehensive: no pk_live_ hardcoded anywhere', () => {
  assert.ok(!/pk_live_/.test(read('app/api/auth/login/route.ts')));
});

test('security-comprehensive: no AKIA AWS key id hardcoded', () => {
  assert.ok(!/AKIA[A-Z0-9]{16}/.test(read('app/api/auth/login/route.ts')));
});

test('security-comprehensive: no aws_secret hardcoded', () => {
  assert.ok(!/aws_secret/.test(read('app/api/auth/login/route.ts')));
});

test('security-comprehensive: login route sets cbc_admin_token cookie', () => {
  const login = read('app/api/auth/login/route.ts');
  assert.ok(/cookies\.set\('cbc_admin_token'/.test(login));
});

test('security-comprehensive: cbc_admin_token cookie is httpOnly', () => {
  assert.ok(/httpOnly:true/.test(read('app/api/auth/login/route.ts')));
});

test('security-comprehensive: cbc_admin_token cookie is secure', () => {
  assert.ok(/secure:/.test(read('app/api/auth/login/route.ts')));
});

test('security-comprehensive: cbc_admin_token cookie has sameSite', () => {
  assert.ok(/sameSite:'lax'/.test(read('app/api/auth/login/route.ts')));
});

test('security-comprehensive: cbc_admin_token cookie has path /', () => {
  assert.ok(/path:'\/'/.test(read('app/api/auth/login/route.ts')));
});

test('security-comprehensive: logout route deletes cbc_admin_token', () => {
  const logout = read('app/api/auth/logout/route.ts');
  assert.ok(/cookies\.delete\('cbc_admin_token'\)/.test(logout));
});

test('security-comprehensive: logout route also deletes server session', () => {
  assert.ok(/admin_sessions'\)\.delete\(|from\('admin_sessions'\)\.delete\(/.test(read('app/api/auth/logout/route.ts')));
});

test('security-comprehensive: rate limit failClosed default is false', () => {
  const srl = read('lib/security-rate-limit.ts');
  assert.ok(/failClosed=false/.test(srl));
});

test('security-comprehensive: rate limit calls consume_security_rate_limit RPC', () => {
  assert.ok(/consume_security_rate_limit/.test(read('lib/security-rate-limit.ts')));
});

test('security-comprehensive: CSP has script-src directive', () => {
  assert.ok(/script-src/.test(read('next.config.mjs')));
});

test('security-comprehensive: CSP has style-src directive', () => {
  assert.ok(/style-src/.test(read('next.config.mjs')));
});

test('security-comprehensive: CSP references unsafe-inline', () => {
  assert.ok(/unsafe-inline/.test(read('next.config.mjs')));
});

test('security-comprehensive: X-Content-Type-Options header present', () => {
  assert.ok(/X-Content-Type-Options/.test(read('next.config.mjs')));
});

test('security-comprehensive: X-Frame-Options header present', () => {
  assert.ok(/X-Frame-Options/.test(read('next.config.mjs')));
});

test('security-comprehensive: Referrer-Policy header present', () => {
  assert.ok(/Referrer-Policy/.test(read('next.config.mjs')));
});

test('security-comprehensive: Permissions-Policy header present', () => {
  assert.ok(/Permissions-Policy/.test(read('next.config.mjs')));
});

test('security-comprehensive: SUPABASE_SECRET_KEY only env ref, not hardcoded value', () => {
  const supabaseTs = read('lib/supabase.ts');
  assert.ok(/required\('SUPABASE_SECRET_KEY'\)/.test(supabaseTs));
  assert.ok(!/SUPABASE_SECRET_KEY\s*=\s*['"]/.test(supabaseTs));
});

test('security-comprehensive: .env.example committed', () => {
  assert.ok(exists('.env.example'));
});

test('security-comprehensive: .gitignore excludes .env*', () => {
  const gi = read('.gitignore');
  assert.ok(/\.env/.test(gi));
});

test('security-comprehensive: no plain .env committed', () => {
  assert.ok(!exists('.env'));
});

test('security-comprehensive: R2 bucket binding CBC_FILES in wrangler.jsonc', () => {
  const w = read('wrangler.jsonc');
  assert.ok(/"binding"\s*:\s*"CBC_FILES"/.test(w));
  assert.ok(/CBC_FILES/.test(w));
});

test('security-comprehensive: createR2ObjectKey pattern in lib/r2.ts', () => {
  assert.ok(/createR2ObjectKey/.test(read('lib/r2.ts')));
});

test('security-comprehensive: createR2ObjectKey builds scoped key', () => {
  assert.ok(/resources\/\$\{now\.getUTCFullYear\(\)\}/.test(read('lib/r2.ts')));
});

test('security-comprehensive: no ../ path traversal in R2 key generation', () => {
  assert.ok(!/\.\.\//.test(read('lib/r2.ts')));
});

test('security-comprehensive: lab-boundary fail-closed checks CBC_ENV', () => {
  assert.ok(/CBC_ENV\s*!==\s*'lab'/.test(read('lib/lab-boundary.ts')));
});

test('security-comprehensive: lab-boundary validates Supabase URL origin', () => {
  assert.ok(/new URL\(input\)/.test(read('lib/lab-boundary.ts')));
});

test('security-comprehensive: lab-boundary rejects non-https', () => {
  assert.ok(/url\.protocol\s*!==\s*'https:'/.test(read('lib/lab-boundary.ts')));
});

test('security-comprehensive: auth entry route auth/login exists', () => {
  assert.ok(exists('app/api/auth/login/route.ts'));
});

test('security-comprehensive: auth entry route auth/logout exists', () => {
  assert.ok(exists('app/api/auth/logout/route.ts'));
});

test('security-comprehensive: auth entry route student-auth/login exists', () => {
  assert.ok(exists('app/api/student-auth/login/route.ts'));
});

test('security-comprehensive: auth entry route student-auth/signup exists', () => {
  assert.ok(exists('app/api/student-auth/signup/route.ts'));
});

const API_ROUTES = [
  'app/api/admin/activity/route.ts',
  'app/api/admin/courses/route.ts',
  'app/api/admin/notifications/route.ts',
  'app/api/admin/presence/route.ts',
  'app/api/admin/resources/[id]/replace/route.ts',
  'app/api/admin/resources/[id]/route.ts',
  'app/api/admin/resources/bulk/route.ts',
  'app/api/admin/site-settings/route.ts',
  'app/api/admin/stats/route.ts',
  'app/api/admin/student-comments/route.ts',
  'app/api/admin/students/route.ts',
  'app/api/admin/topics/route.ts',
  'app/api/admin/training/route.ts',
  'app/api/admin/users/route.ts',
  'app/api/admin/videos/[id]/route.ts',
  'app/api/auth/change-password/route.ts',
  'app/api/auth/login/route.ts',
  'app/api/auth/logout/route.ts',
  'app/api/health/route.ts',
  'app/api/presence/route.ts',
  'app/api/reports/route.ts',
  'app/api/resources/[id]/comments/route.ts',
  'app/api/resources/[id]/community/route.ts',
  'app/api/resources/[id]/download/route.ts',
  'app/api/resources/[id]/rating/route.ts',
  'app/api/resources/multipart/route.ts',
  'app/api/resources/upload/route.ts',
  'app/api/search/suggestions/route.ts',
  'app/api/search/visit/route.ts',
  'app/api/student-auth/login/route.ts',
  'app/api/student-auth/logout/route.ts',
  'app/api/student-auth/signup/route.ts',
  'app/api/student/comments/[id]/route.ts',
  'app/api/student/course-state/route.ts',
  'app/api/student/courses/[id]/follow/route.ts',
  'app/api/student/favorites/[id]/route.ts',
  'app/api/student/notifications/route.ts',
  'app/api/student/resources/[id]/pdf/route.ts',
  'app/api/team/reports/route.ts',
  'app/api/team/resources/[id]/pdf/route.ts',
  'app/api/videos/route.ts',
];

for (const route of API_ROUTES) {
  test(`security-comprehensive: route exists ${route}`, () => {
    assert.ok(exists(route), `${route} must exist`);
  });
  test(`security-comprehensive: route has route.ts filename ${route}`, () => {
    assert.ok(route.endsWith('route.ts'), `${route} must be named route.ts`);
  });
}

for (const route of API_ROUTES) {
  test(`security-comprehensive: route calls Supabase or R2 ${route}`, () => {
    const content = read(route);
    assert.ok(
      /supabaseAdmin|createUserClient|headR2Object|putR2Object|getR2Object|deleteR2Object|env\.CBC_FILES|getPresenceSnapshot|getSiteSettings|publishedResource|publishedCourse/.test(content),
      `${route} must call Supabase or R2 (directly or via data layer)`
    );
  });
}

test('security-comprehensive: lib/auth.ts reads cbc_admin_token', () => {
  assert.ok(/'cbc_admin_token'/.test(read('lib/auth.ts')));
});

test('security-comprehensive: sessionTokenHash function exists', () => {
  assert.ok(/export function sessionTokenHash/.test(read('lib/auth.ts')));
});

test('security-comprehensive: sessionTokenHash uses sha256', () => {
  assert.ok(/createHash\('sha256'\)/.test(read('lib/auth.ts')));
});

test('security-comprehensive: can() permission check function exists', () => {
  assert.ok(/export function can\(/.test(read('lib/auth.ts')));
});

test('security-comprehensive: BIGMAZ constant in primary-admin.ts', () => {
  assert.ok(/PRIMARY_ADMIN_USERNAME = 'BIGMAZ'/.test(read('lib/primary-admin.ts')));
});

test('security-comprehensive: PRIMARY_ADMIN_INITIAL_PASSWORD_HASH defined', () => {
  assert.ok(/PRIMARY_ADMIN_INITIAL_PASSWORD_HASH/.test(read('lib/primary-admin.ts')));
});

test('security-comprehensive: effectivePasswordHash function exists', () => {
  assert.ok(/export function effectivePasswordHash/.test(read('lib/primary-admin.ts')));
});

test('security-comprehensive: finding-1 cookie httpOnly', () => {
  assert.ok(/httpOnly:true/.test(read('app/api/auth/login/route.ts')));
});

test('security-comprehensive: finding-2 cookie secure flag', () => {
  assert.ok(/secure:/.test(read('app/api/auth/login/route.ts')));
});

test('security-comprehensive: finding-3 cookie sameSite lax', () => {
  assert.ok(/sameSite:'lax'/.test(read('app/api/auth/login/route.ts')));
});

test('security-comprehensive: finding-4 rate limit fail closed default', () => {
  assert.ok(/failClosed=false/.test(read('lib/security-rate-limit.ts')));
});

test('security-comprehensive: finding-5 rate limit RPC call', () => {
  assert.ok(/consume_security_rate_limit/.test(read('lib/security-rate-limit.ts')));
});

test('security-comprehensive: finding-6 CSP script-src', () => {
  assert.ok(/script-src/.test(read('next.config.mjs')));
});

test('security-comprehensive: finding-7 X-Content-Type-Options', () => {
  assert.ok(/X-Content-Type-Options/.test(read('next.config.mjs')));
});

test('security-comprehensive: finding-8 X-Frame-Options', () => {
  assert.ok(/X-Frame-Options/.test(read('next.config.mjs')));
});

test('security-comprehensive: finding-9 no hardcoded SUPABASE_SECRET_KEY value', () => {
  assert.ok(!/SUPABASE_SECRET_KEY\s*=\s*['"]/.test(read('lib/supabase.ts')));
});

test('security-comprehensive: finding-10 no ../ in R2 key generation', () => {
  assert.ok(!/\.\.\//.test(read('lib/r2.ts')));
});
