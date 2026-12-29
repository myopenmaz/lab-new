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

test('auth-comprehensive: team login route exists', () => {
  assert.ok(exists('app/api/auth/login/route.ts'));
});

test('auth-comprehensive: team login accepts username', () => {
  assert.ok(/body\.username/.test(read('app/api/auth/login/route.ts')));
});

test('auth-comprehensive: team login accepts password', () => {
  assert.ok(/body\.password/.test(read('app/api/auth/login/route.ts')));
});

test('auth-comprehensive: team logout route exists', () => {
  assert.ok(exists('app/api/auth/logout/route.ts'));
});

test('auth-comprehensive: team logout clears cookie', () => {
  assert.ok(/cookies\.delete\('cbc_admin_token'\)/.test(read('app/api/auth/logout/route.ts')));
});

test('auth-comprehensive: student signup route exists', () => {
  assert.ok(exists('app/api/student-auth/signup/route.ts'));
});

test('auth-comprehensive: student login route exists', () => {
  assert.ok(exists('app/api/student-auth/login/route.ts'));
});

test('auth-comprehensive: student logout route exists', () => {
  assert.ok(exists('app/api/student-auth/logout/route.ts'));
});

test('auth-comprehensive: team change-password route exists', () => {
  assert.ok(exists('app/api/auth/change-password/route.ts'));
});

test('auth-comprehensive: currentAdmin function exists in lib/auth.ts', () => {
  assert.ok(/export async function currentAdmin/.test(read('lib/auth.ts')));
});

test('auth-comprehensive: currentStudent function exists in lib/student-auth.ts', () => {
  assert.ok(/export async function currentStudent/.test(read('lib/student-auth.ts')));
});

test('auth-comprehensive: can() permission check function exists', () => {
  assert.ok(/export function can\(/.test(read('lib/auth.ts')));
});

test('auth-comprehensive: role hierarchy leader present', () => {
  assert.ok(/'leader'/.test(read('lib/roles.ts')));
});

test('auth-comprehensive: role hierarchy co_leader present', () => {
  assert.ok(/'co_leader'/.test(read('lib/roles.ts')));
});

test('auth-comprehensive: role hierarchy member present', () => {
  assert.ok(/'member'/.test(read('lib/roles.ts')));
});

test('auth-comprehensive: role hierarchy primary_admin present', () => {
  assert.ok(/'primary_admin'/.test(read('lib/roles.ts')));
});

test('auth-comprehensive: sessionTokenHash SHA-256 in lib/auth.ts', () => {
  assert.ok(/createHash\('sha256'\)/.test(read('lib/auth.ts')));
});

test('auth-comprehensive: effectivePasswordHash in lib/primary-admin.ts', () => {
  assert.ok(/export function effectivePasswordHash/.test(read('lib/primary-admin.ts')));
});

test('auth-comprehensive: ensureStudentForAuthUser in lib/student-auth.ts', () => {
  assert.ok(/export async function ensureStudentForAuthUser/.test(read('lib/student-auth.ts')));
});

test('auth-comprehensive: logStudentActivity in lib/student-auth.ts', () => {
  assert.ok(/export async function logStudentActivity/.test(read('lib/student-auth.ts')));
});

test('auth-comprehensive: notifyCourseFollowers in lib/notifications.ts', () => {
  assert.ok(/export async function notifyCourseFollowers/.test(read('lib/notifications.ts')));
});

test('auth-comprehensive: team session validation flow via currentAdmin', () => {
  const auth = read('lib/auth.ts');
  assert.ok(/cookies\([^)]*\)\)?\.get\('cbc_admin_token'\)/.test(auth));
  assert.ok(/sessionTokenHash\(token\)/.test(auth));
});

test('auth-comprehensive: student session validation flow via currentStudent', () => {
  const sa = read('lib/student-auth.ts');
  assert.ok(/createUserClient\(\)/.test(sa));
  assert.ok(/auth\.getUser\(\)/.test(sa));
});

const AUTH_GATED_ROUTES = [
  'app/api/admin/activity/route.ts',
  'app/api/admin/courses/route.ts',
  'app/api/admin/notifications/route.ts',
  'app/api/admin/presence/route.ts',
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
  'app/api/student-auth/logout/route.ts',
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

for (const route of AUTH_GATED_ROUTES) {
  test(`auth-comprehensive: auth gate present ${route}`, () => {
    const content = read(route);
    assert.ok(
      /currentAdmin|currentStudent|\bcan\(/.test(content),
      `${route} must have an auth gate (currentAdmin, currentStudent, or can)`
    );
  });
}

const LIB_FILES = [
  'lib/auth.ts',
  'lib/student-auth.ts',
  'lib/roles.ts',
  'lib/primary-admin.ts',
  'lib/notifications.ts',
  'lib/security-rate-limit.ts',
  'lib/r2.ts',
  'lib/lab-boundary.ts',
  'lib/password.ts',
  'lib/supabase.ts',
  'lib/supabase-server.ts',
  'lib/team-access.ts',
  'lib/student-access.ts',
  'lib/site.ts',
  'lib/student-page.ts',
  'lib/presence.ts',
  'lib/upload-policy.ts',
  'lib/features.ts',
  'lib/constants.ts',
];

const LIB_EXPORTS = {
  'lib/auth.ts': ['sessionTokenHash', 'currentAdmin', 'can'],
  'lib/student-auth.ts': ['currentStudent', 'ensureStudentForAuthUser', 'logStudentActivity'],
  'lib/roles.ts': ['TEAM_ROLES', 'ROLE_PERMISSIONS'],
  'lib/primary-admin.ts': ['PRIMARY_ADMIN_USERNAME', 'effectivePasswordHash'],
  'lib/notifications.ts': ['notifyCourseFollowers'],
  'lib/security-rate-limit.ts': ['consumeRateLimit', 'clientIp'],
  'lib/r2.ts': ['createR2ObjectKey', 'putR2Object', 'headR2Object', 'getR2Object', 'deleteR2Object'],
  'lib/lab-boundary.ts': ['assertLabSupabaseUrl'],
  'lib/password.ts': ['hashPassword', 'verifyPassword'],
  'lib/supabase.ts': ['supabaseAdmin'],
  'lib/supabase-server.ts': ['createUserClient'],
  'lib/team-access.ts': ['canPreviewTeamPdf'],
  'lib/student-access.ts': ['publishedResource', 'publishedCourse'],
  'lib/site.ts': ['getSiteSettings'],
  'lib/student-page.ts': ['requireStudent'],
  'lib/presence.ts': ['getPresenceSnapshot'],
  'lib/upload-policy.ts': ['maxPdfBytes', 'expectedPartBytes'],
  'lib/features.ts': ['TRANSCRIPT_BRANDING_ENABLED'],
  'lib/constants.ts': ['RESOURCE_TYPES'],
};

for (const file of LIB_FILES) {
  test(`auth-comprehensive: lib file exists ${file}`, () => {
    assert.ok(exists(file), `${file} must exist`);
  });
}

for (const [file, exports] of Object.entries(LIB_EXPORTS)) {
  for (const exp of exports) {
    test(`auth-comprehensive: ${file} exports ${exp}`, () => {
      assert.ok(new RegExp(`export (async )?function ${exp}|export const ${exp}|export .*\\b${exp}\\b`).test(read(file)), `${file} must export ${exp}`);
    });
  }
}

test('auth-comprehensive: team login validates credentials before session', () => {
  const login = read('app/api/auth/login/route.ts');
  assert.ok(/verifyPassword/.test(login));
});

test('auth-comprehensive: student signup validates email and password', () => {
  const signup = read('app/api/student-auth/signup/route.ts');
  assert.ok(/emailPattern/.test(signup));
  assert.ok(/password\.length/.test(signup));
});

test('auth-comprehensive: student login rate limited', () => {
  assert.ok(/consumeRateLimit/.test(read('app/api/student-auth/login/route.ts')));
});

test('auth-comprehensive: signup rate limited', () => {
  assert.ok(/consumeRateLimit/.test(read('app/api/student-auth/signup/route.ts')));
});

test('auth-comprehensive: can() returns true for primary_admin', () => {
  assert.ok(/role==='primary_admin'\)?return true/.test(read('lib/auth.ts')));
});

test('auth-comprehensive: currentAdmin returns null when no token', () => {
  assert.ok(/if\(!token\)return null/.test(read('lib/auth.ts')));
});
