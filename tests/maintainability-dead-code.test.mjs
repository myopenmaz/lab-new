import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';

function read(path) {
  return readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
}

function join(d, name) {
  return d === '.' ? name : `${d}/${name}`;
}

function sourceFiles(dirs, exts = ['.ts', '.tsx', '.mjs', '.cts']) {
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

const appSource = sourceFiles(['lib', 'components', 'app']);
const buildConfig = ['vite.config.ts', 'wrangler.jsonc'].map(f => read(f));

test('grep for CourseNavigator imports across repo — expect zero (dead component)', async () => {
  const rx = /from\s*['"][^'"]*\/CourseNavigator['"]/;
  const files = sourceFiles(['.']).filter(f => !f.startsWith('tests/') && f !== 'components/CourseNavigator.tsx');
  let importers = 0;
  for (const f of files) {
    if (rx.test(read(f))) importers++;
  }
  assert.equal(importers, 0, `${importers} file(s) import CourseNavigator`);
});

test('grep for LoginGateway imports across repo — expect zero (only StudentLoginGateway imported directly)', async () => {
  const rx = /from\s*['"][^'"]*\/LoginGateway['"]/;
  const files = sourceFiles(['.']).filter(f => !f.startsWith('tests/') && f !== 'components/LoginGateway.tsx');
  let importers = 0;
  for (const f of files) {
    if (rx.test(read(f))) importers++;
  }
  assert.equal(importers, 0, `${importers} file(s) import LoginGateway`);
});

test('package.json devDependencies: 7 unused', async () => {
  const pkg = JSON.parse(read('package.json'));
  const devDeps = Object.keys(pkg.devDependencies || {});
  assert.equal(devDeps.length, 10, 'total devDependencies');
  function usedAnywhere(name) {
    return appSource.some(f => read(f).includes(name)) || buildConfig.some(c => c.includes(name));
  }
  const unused = devDeps.filter(name => !usedAnywhere(name));
  assert.equal(unused.length, 7, 'unused devDependencies: ' + JSON.stringify(unused));
});

test('orphaned tables have zero .from() references: creators, member_roles, profiles, resource_files, security_rate_limits, topics', async () => {
  const tables = ['creators', 'member_roles', 'profiles', 'resource_files', 'security_rate_limits', 'topics'];
  for (const table of tables) {
    let refs = 0;
    const needle = `.from('${table}')`;
    for (const f of appSource) {
      if (read(f).includes(needle)) refs++;
    }
    assert.equal(refs, 0, `${table} is referenced by ${refs} .from() call(s)`);
  }
});
