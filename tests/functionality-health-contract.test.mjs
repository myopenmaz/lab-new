import { test } from 'node:test';
import { strict as assert } from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url);
function read(p) { return readFileSync(new URL(p, ROOT), 'utf8'); }

test('app/api/health/route.ts exists', () => {
  assert.doesNotThrow(() => read('app/api/health/route.ts'), 'app/api/health/route.ts must exist');
});

test('health route checks R2 bucket', () => {
  const src = read('app/api/health/route.ts');
  assert.match(src, /CBC_FILES|r2/i, 'health route must check the R2 bucket');
});

test('health route checks D1 database', () => {
  const src = read('app/api/health/route.ts');
  assert.match(src, /healthCheckD1|env\.DB/, 'health route must check the D1 database');
  assert.match(src, /checks\.d1/, 'health route must expose the D1 check');
});

test('health route has no Supabase dependency', () => {
  const src = read('app/api/health/route.ts');
  assert.doesNotMatch(src, /supabase/i, 'health route must not reference Supabase');
});

test('health returns healthy or degraded status', () => {
  const src = read('app/api/health/route.ts');
  assert.match(src, /'healthy'|"healthy"/, 'health route must return healthy status');
  assert.match(src, /'degraded'|"degraded"/, 'health route must return degraded status');
});

test('lab-boundary.ts validates the LAB environment (fail-closed)', () => {
  const src = read('lib/lab-boundary.ts');
  assert.match(src, /assertLabEnvironment/, 'lab-boundary.ts must export assertLabEnvironment');
  assert.match(src, /CBC_ENV/, 'lab-boundary.ts must bind to CBC_ENV');
  assert.match(src, /throw new Error/, 'lab-boundary.ts must fail closed by throwing on invalid input');
  assert.match(src, /lab/, 'lab-boundary.ts must require the lab environment');
});
