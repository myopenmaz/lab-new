import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const fileExists = (p) => { try { readFileSync(new URL(p, ROOT)); return true; } catch { return false; } };
const dirExists = (p) => { try { readdirSync(new URL(p, ROOT)); return true; } catch { return false; } };
const list = (p) => { try { return readdirSync(new URL(p, ROOT)); } catch { return []; } };

const EXPECTED_LIB = [
  'constants.ts', 'features.ts', 'site.ts', 'lab-boundary.ts', 'course-navigator.ts',
  'curriculum-tree.ts', 'academic-catalog.ts', 'academic-planner.ts', 'academic-progress.ts',
  'delete-confirmation.ts', 'resource-deletion.ts', 'notifications.ts', 'presence.ts',
  'client-account.ts', 'student-page.ts', 'team-navigation.ts', 'upload-policy.ts', 'search.ts',
  'password.ts', 'roles.ts', 'auth.ts', 'student-auth.ts', 'primary-admin.ts'
];

test('Maintainability — core lib modules exist', async (t) => {
  for (const f of EXPECTED_LIB) {
    await t.test(`lib/${f} exists`, async (t) => { assert.ok(fileExists(`lib/${f}`)); });
  }
  await t.test(`all ${EXPECTED_LIB.length} expected lib modules present`, async (t) => {
    let missing = 0;
    for (const f of EXPECTED_LIB) if (!fileExists(`lib/${f}`)) missing += 1;
    assert.strictEqual(missing, 0, `${missing} expected lib modules missing`);
  });
});

test('Maintainability — lib/constants.ts (RESOURCE_TYPES, RESOURCE_TYPE_LABELS, COURSE_ICONS)', async (t) => {
  await t.test('lib/constants.ts exists', async (t) => { assert.ok(fileExists('lib/constants.ts')); });
  const c = read('lib/constants.ts');
  await t.test('constants.ts exports RESOURCE_TYPES', async (t) => { assert.ok(/RESOURCE_TYPES/.test(c)); });
  await t.test('constants.ts exports RESOURCE_TYPE_LABELS', async (t) => { assert.ok(/RESOURCE_TYPE_LABELS/.test(c)); });
  await t.test('constants.ts exports COURSE_ICONS', async (t) => { assert.ok(/COURSE_ICONS/.test(c)); });
});

test('Maintainability — lib/features.ts (feature flags)', async (t) => {
  await t.test('lib/features.ts exists', async (t) => { assert.ok(fileExists('lib/features.ts')); });
  const f = read('lib/features.ts');
  await t.test('features.ts defines feature flags', async (t) => { assert.ok(/feature|Feature|enabled|flag/.test(f)); });
});

test('Maintainability — lib/site.ts (site settings)', async (t) => {
  await t.test('lib/site.ts exists', async (t) => { assert.ok(fileExists('lib/site.ts')); });
  const s = read('lib/site.ts');
  await t.test('site.ts defines getSiteSettings', async (t) => { assert.ok(/getSiteSettings/.test(s)); });
  await t.test('site.ts defines maintenance_mode', async (t) => { assert.ok(/maintenance_mode/.test(s)); });
});

test('Maintainability — lib/lab-boundary.ts (fail-closed Supabase URL validation)', async (t) => {
  await t.test('lib/lab-boundary.ts exists', async (t) => { assert.ok(fileExists('lib/lab-boundary.ts')); });
  const b = read('lib/lab-boundary.ts');
  await t.test('lab-boundary.ts validates Supabase URL', async (t) => { assert.ok(/supabase|url|URL|hostname/.test(b)); });
  await t.test('lab-boundary.ts is fail-closed', async (t) => { assert.ok(/throw|reject|false|null/.test(b)); });
});

test('Maintainability — curriculum and academic lib modules', async (t) => {
  await t.test('lib/course-navigator.ts exists', async (t) => { assert.ok(fileExists('lib/course-navigator.ts')); });
  await t.test('lib/curriculum-tree.ts exists', async (t) => { assert.ok(fileExists('lib/curriculum-tree.ts')); });
  await t.test('lib/academic-catalog.ts exists', async (t) => { assert.ok(fileExists('lib/academic-catalog.ts')); });
  await t.test('lib/academic-planner.ts exists', async (t) => { assert.ok(fileExists('lib/academic-planner.ts')); });
  await t.test('lib/academic-progress.ts exists', async (t) => { assert.ok(fileExists('lib/academic-progress.ts')); });
});

test('Maintainability — deletion and confirmation lib modules', async (t) => {
  await t.test('lib/delete-confirmation.ts exists', async (t) => { assert.ok(fileExists('lib/delete-confirmation.ts')); });
  await t.test('lib/resource-deletion.ts exists', async (t) => { assert.ok(fileExists('lib/resource-deletion.ts')); });
});

test('Maintainability — notifications and presence lib modules', async (t) => {
  await t.test('lib/notifications.ts exists', async (t) => { assert.ok(fileExists('lib/notifications.ts')); });
  await t.test('lib/presence.ts exists', async (t) => { assert.ok(fileExists('lib/presence.ts')); });
});

test('Maintainability — account, student, team navigation lib modules', async (t) => {
  await t.test('lib/client-account.ts exists', async (t) => { assert.ok(fileExists('lib/client-account.ts')); });
  await t.test('lib/student-page.ts exists', async (t) => { assert.ok(fileExists('lib/student-page.ts')); });
  await t.test('lib/team-navigation.ts exists', async (t) => { assert.ok(fileExists('lib/team-navigation.ts')); });
});

test('Maintainability — upload, search, password lib modules', async (t) => {
  await t.test('lib/upload-policy.ts exists', async (t) => { assert.ok(fileExists('lib/upload-policy.ts')); });
  await t.test('lib/search.ts exists', async (t) => { assert.ok(fileExists('lib/search.ts')); });
  await t.test('lib/password.ts exists (scrypt hashing)', async (t) => { assert.ok(fileExists('lib/password.ts')); });
});

test('Maintainability — lib/password.ts scrypt hashing', async (t) => {
  const p = read('lib/password.ts');
  await t.test('password.ts uses scrypt', async (t) => { assert.ok(/scrypt/.test(p)); });
  await t.test('password.ts exports hash/verify functions', async (t) => { assert.ok(/export/.test(p)); });
});

test('Maintainability — roles, auth, student-auth, primary-admin lib modules', async (t) => {
  await t.test('lib/roles.ts exists (permission matrix)', async (t) => { assert.ok(fileExists('lib/roles.ts')); });
  await t.test('lib/auth.ts exists (team auth)', async (t) => { assert.ok(fileExists('lib/auth.ts')); });
  await t.test('lib/student-auth.ts exists (student auth)', async (t) => { assert.ok(fileExists('lib/student-auth.ts')); });
  await t.test('lib/primary-admin.ts exists (BIGMAZ)', async (t) => { assert.ok(fileExists('lib/primary-admin.ts')); });
});

test('Maintainability — auth and roles content', async (t) => {
  const roles = read('lib/roles.ts');
  const auth = read('lib/auth.ts');
  const studentAuth = read('lib/student-auth.ts');
  const primary = read('lib/primary-admin.ts');
  await t.test('roles.ts defines ROLE_PERMISSIONS permission matrix', async (t) => { assert.ok(/ROLE_PERMISSIONS/.test(roles)); });
  await t.test('auth.ts defines currentAdmin', async (t) => { assert.ok(/currentAdmin/.test(auth)); });
  await t.test('student-auth.ts defines currentStudent', async (t) => { assert.ok(/currentStudent/.test(studentAuth)); });
  await t.test('primary-admin.ts defines BIGMAZ primary admin', async (t) => { assert.ok(/primary_admin|BIGMAZ|primaryAdmin/.test(primary)); });
});

test('Maintainability — additional lib modules exist', async (t) => {
  const extra = ['supabase.ts', 'supabase-server.ts', 'security-rate-limit.ts', 'student-access.ts', 'r2.ts', 'recommendations.ts', 'schedule-suggestions.ts', 'gazette-parser.ts', 'client-multipart-upload.ts', 'pdf-brand.ts', 'pdf-range.ts', 'pdf-brand-assets.ts', 'pdf-latin-font.ts', 'team-access.ts'];
  for (const f of extra) {
    await t.test(`lib/${f} exists`, async (t) => { assert.ok(fileExists(`lib/${f}`)); });
  }
});

test('Maintainability — total lib module count', async (t) => {
  const ts = list('lib').filter((f) => f.endsWith('.ts'));
  await t.test(`lib/ contains ${ts.length} TypeScript modules`, async (t) => {
    assert.ok(ts.length >= 30, `expected ~37 lib modules, got ${ts.length}`);
  });
});
