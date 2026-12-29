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

test('health route checks Supabase auth', () => {
  const src = read('app/api/health/route.ts');
  assert.match(src, /auth\/v1\/health/, 'health route must check Supabase auth');
});

test('health route checks Supabase admin', () => {
  const src = read('app/api/health/route.ts');
  assert.match(src, /supabaseAdmin/, 'health route must check Supabase admin');
});

test('health returns healthy or degraded status', () => {
  const src = read('app/api/health/route.ts');
  assert.match(src, /'healthy'|"healthy"/, 'health route must return healthy status');
  assert.match(src, /'degraded'|"degraded"/, 'health route must return degraded status');
});

test('lab-boundary.ts validates Supabase URL/project ref (fail-closed)', () => {
  const src = read('lib/lab-boundary.ts');
  assert.match(src, /assertLabSupabaseUrl/, 'lab-boundary.ts must export assertLabSupabaseUrl');
  assert.match(src, /new URL\(/, 'lab-boundary.ts must parse the Supabase URL');
  assert.match(src, /throw new Error/, 'lab-boundary.ts must fail closed by throwing on invalid input');
  assert.match(src, /cmdqjkgsiyjyrijxhiiw/, 'lab-boundary.ts must bind to the expected lab Supabase project ref');
});
