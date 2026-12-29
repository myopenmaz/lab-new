import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';

function read(path) {
  return readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
}

function exists(path) {
  try {
    statSync(new URL(`../${path}`, import.meta.url));
    return true;
  } catch {
    return false;
  }
}

function join(d, name) {
  return d === '.' ? name : `${d}/${name}`;
}

function countFiles(dir, ext) {
  let n = 0;
  function walk(d) {
    for (const e of readdirSync(new URL(`../${d}`, import.meta.url), {withFileTypes: true})) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile() && (!ext || e.name.endsWith(ext))) n++;
    }
  }
  walk(dir);
  return n;
}

function sourceFiles(dirs = ['.'], exts = ['.ts', '.tsx', '.mjs', '.cts']) {
  const out = [];
  function walk(d) {
    for (const e of readdirSync(new URL(`../${d}`, import.meta.url), {withFileTypes: true})) {
      if (e.name === 'node_modules') continue;
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile() && exts.some(x => e.name.endsWith(x))) out.push(p);
    }
  }
  for (const d of dirs) walk(d);
  return out;
}

test('lib/ contains about 37 files', async () => {
  assert.equal(countFiles('lib'), 37);
});

test('components/ contains about 44 .tsx files', async () => {
  assert.equal(countFiles('components', '.tsx'), 44);
});

test('app/api/ contains 41 route.ts API routes', async () => {
  assert.equal(countFiles('app/api', 'route.ts'), 41);
});

test('app/api/admin/resources/route.ts is MISSING (gap: 41 actual vs 42 claimed)', async () => {
  assert.equal(exists('app/api/admin/resources/route.ts'), false);
});

test('components/CourseNavigator.tsx has zero cross-file imports (dead code)', async () => {
  const rx = /from\s*['"][^'"]*\/CourseNavigator['"]/;
  const files = sourceFiles().filter(f => !f.startsWith('tests/') && f !== 'components/CourseNavigator.tsx');
  let importers = 0;
  for (const f of files) {
    if (rx.test(read(f))) importers++;
  }
  assert.equal(importers, 0, `${importers} file(s) import CourseNavigator`);
});

test('components/LoginGateway.tsx has zero cross-file imports (dead code; only StudentLoginGateway imported directly)', async () => {
  const rx = /from\s*['"][^'"]*\/LoginGateway['"]/;
  const files = sourceFiles().filter(f => !f.startsWith('tests/') && f !== 'components/LoginGateway.tsx');
  let importers = 0;
  for (const f of files) {
    if (rx.test(read(f))) importers++;
  }
  assert.equal(importers, 0, `${importers} file(s) import LoginGateway`);
});

test('lib/academic-progress.ts dead functions are not called anywhere', async () => {
  const files = sourceFiles().filter(f => f !== 'lib/academic-progress.ts' && f !== 'tests/structure-feature-boundaries.test.mjs');
  for (const fn of ['academicStorageKey(', 'parseAcademicProgress(', 'serializeAcademicProgress(']) {
    let hits = 0;
    for (const f of files) {
      if (read(f).includes(fn)) hits++;
    }
    assert.equal(hits, 0, `${fn} referenced by ${hits} file(s)`);
  }
});

test('lib/auth.ts cross-feature leak: imports from lib/team-access.ts', async () => {
  const auth = read('lib/auth.ts');
  assert.ok(auth.includes("from './team-access'"), 'auth.ts imports from team-access.ts');
});
