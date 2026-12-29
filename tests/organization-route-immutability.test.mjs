import { test } from 'node:test';
import { strict as assert } from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url);
function read(p) { return readFileSync(new URL(p, ROOT), 'utf8'); }
function exists(p) {
  try { readFileSync(new URL(p, ROOT)); return true; } catch { return false; }
}
function collectRouteFiles(dir, out = []) {
  for (const entry of readdirSync(new URL(dir, ROOT), { withFileTypes: true })) {
    const full = dir.endsWith('/') ? dir + entry.name : dir + '/' + entry.name;
    if (entry.isDirectory()) collectRouteFiles(full + '/', out);
    else if (entry.name === 'route.ts') out.push(full);
  }
  return out;
}

test('all app/api route files use the route.ts filename', () => {
  const routeFiles = collectRouteFiles('app/api/');
  assert.ok(routeFiles.length > 0, 'expected at least one app/api route.ts file');
  for (const f of routeFiles) {
    assert.match(f, /route\.ts$/, `${f} must be named route.ts`);
  }
});

test('there are 41 app/api route.ts files (App Router path immutability)', () => {
  const routeFiles = collectRouteFiles('app/api/');
  assert.strictEqual(routeFiles.length, 41, `expected exactly 41 app/api route.ts files, found ${routeFiles.length}`);
});

test('app/layout.tsx exists (root layout)', () => {
  assert.ok(exists('app/layout.tsx'), 'app/layout.tsx must exist as the root layout');
});

test('no app/features/ directory exists under app/ (App Router immutability constraint)', () => {
  assert.ok(!exists('app/features'), 'app/features must not exist under app/ (App Router route segments are immutable)');
});
