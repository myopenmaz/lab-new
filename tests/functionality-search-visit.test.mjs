import { test } from 'node:test';
import { strict as assert } from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url);
function read(p) { return readFileSync(new URL(p, ROOT), 'utf8'); }
function exists(p) {
  try { readFileSync(new URL(p, ROOT)); return true; } catch { return false; }
}

test('app/api/search/suggestions/route.ts exists', () => {
  assert.ok(exists('app/api/search/suggestions/route.ts'), 'app/api/search/suggestions/route.ts must exist');
});

test('app/api/search/visit/route.ts exists', () => {
  assert.ok(exists('app/api/search/visit/route.ts'), 'app/api/search/visit/route.ts must exist');
});

test('lib/search.ts exports search functions', () => {
  const src = read('lib/search.ts');
  assert.match(src, /export\s+async\s+function\s+getSearchSuggestions/, 'lib/search.ts must export getSearchSuggestions');
  assert.match(src, /export\s+async\s+function\s+searchCBC/, 'lib/search.ts must export searchCBC');
});

test('pg_trgm or fuzzy search referenced in migrations', () => {
  const migrationFiles = [];
  function collect(dir) {
    for (const entry of readdirSync(new URL(dir, ROOT), { withFileTypes: true })) {
      const full = dir.endsWith('/') ? dir + entry.name : dir + '/' + entry.name;
      if (entry.isDirectory()) collect(full + '/');
      else if (entry.name.endsWith('.sql')) migrationFiles.push(full);
    }
  }
  collect('supabase/migrations/');
  let pgTrgmFound = 0;
  let fuzzyFound = 0;
  for (const f of migrationFiles) {
    const sql = read(f);
    if (/pg_trgm/i.test(sql)) pgTrgmFound += 1;
    if (/fuzzy|trigram|similarity/i.test(sql)) fuzzyFound += 1;
  }
  assert.ok(pgTrgmFound > 0 || fuzzyFound > 0, `expected pg_trgm or fuzzy search referenced in migrations; checked ${migrationFiles.length} migration files`);
});
