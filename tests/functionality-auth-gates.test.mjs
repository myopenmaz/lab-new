import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';

function read(path) {
  return readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
}

const unauthRoutes = [
  'app/api/auth/login/route.ts',
  'app/api/auth/logout/route.ts',
  'app/api/health/route.ts',
  'app/api/student-auth/login/route.ts',
  'app/api/student-auth/signup/route.ts'
];

test('36 of 41 API routes enforce auth gates (currentAdmin/currentStudent/can)', async () => {
  const routes = readdirSync(new URL('../app/api', import.meta.url), {recursive: true})
    .filter(e => e.endsWith('route.ts'))
    .map(e => 'app/api/' + e);
  assert.equal(routes.length, 41);
  let gated = 0;
  for (const route of routes) {
    if (/currentAdmin\(|currentStudent\(|can\(/.test(read(route))) gated++;
  }
  assert.equal(gated, 36, `${gated} routes enforce an auth gate`);
});

test('the 5 unauthenticated routes are identified: auth/login, auth/logout, health, student-auth/login, student-auth/signup', async () => {
  assert.equal(unauthRoutes.length, 5);
  for (const route of unauthRoutes) {
    assert.ok(
      !/currentAdmin\(|currentStudent\(|can\(/.test(read(route)),
      `${route} has no server auth gate`
    );
  }
});

test('can() function exists in lib/auth.ts', async () => {
  const auth = read('lib/auth.ts');
  assert.ok(auth.includes('export function can(admin:any,perm:string)'), 'can() is defined in lib/auth.ts');
});

test('canPreviewTeamPdf is referenced in lib/team-access.ts', async () => {
  const team = read('lib/team-access.ts');
  assert.ok(team.includes('export function canPreviewTeamPdf(admin:any)'), 'canPreviewTeamPdf defined in lib/team-access.ts');
});
