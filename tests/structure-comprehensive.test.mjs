import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const fileExists = (p) => { try { readFileSync(new URL(p, ROOT)); return true; } catch { return false; } };
const dirExists = (p) => { try { readdirSync(new URL(p, ROOT)); return true; } catch { return false; } };
const list = (p) => { try { return readdirSync(new URL(p, ROOT)); } catch { return []; } };
const sourceFiles = () => {
  const out = [];
  const walk = (d) => {
    for (const entry of list(d)) {
      const full = `${d}/${entry}`.replace(/\/+/g, '/');
      if (fileExists(full)) out.push(full);
      else if (dirExists(full)) walk(full);
    }
  };
  for (const d of ['lib', 'components', 'app', 'scripts']) walk(d);
  return out.filter((f) => /\.(ts|tsx|mjs)$/.test(f));
};
const countFromRefs = (table) => {
  let n = 0;
  const rx = new RegExp(`\\.from\\(['\"]${table}['\"]\\)`);
  for (const f of sourceFiles()) {
    if (f.includes(`node_modules`)) continue;
    if (rx.test(read(f))) n += 1;
  }
  return n;
};
const countImportOf = (name) => {
  let n = 0;
  const rx = new RegExp(`from\\s*['\"][^'\"]*\\/${name}['\"]`);
  for (const f of sourceFiles()) {
    if (f.includes(`node_modules`) || f.includes(`/tests/`)) continue;
    if (rx.test(read(f))) n += 1;
  }
  return n;
};

test('CBC structure — repository root and top-level config files', async (t) => {
  await t.test('repository root is readable and non-empty', async (t) => {
    assert.ok(dirExists(''), 'root directory is readable');
    assert.ok(list('').length > 0, 'root contains entries');
  });
  await t.test('package.json exists', async (t) => { assert.ok(fileExists('package.json')); });
  await t.test('package-lock.json exists', async (t) => { assert.ok(fileExists('package-lock.json')); });
  await t.test('next.config.mjs exists', async (t) => { assert.ok(fileExists('next.config.mjs')); });
  await t.test('tsconfig.json exists', async (t) => { assert.ok(fileExists('tsconfig.json')); });
  await t.test('wrangler.jsonc exists', async (t) => { assert.ok(fileExists('wrangler.jsonc')); });
  await t.test('vite.config.ts exists', async (t) => { assert.ok(fileExists('vite.config.ts')); });
  await t.test('next-env.d.ts exists', async (t) => { assert.ok(fileExists('next-env.d.ts')); });
  await t.test('cloudflare-env.d.ts exists', async (t) => { assert.ok(fileExists('cloudflare-env.d.ts')); });
  await t.test('.gitignore exists', async (t) => { assert.ok(fileExists('.gitignore')); });
  await t.test('.env.example exists', async (t) => { assert.ok(fileExists('.env.example')); });
  await t.test('AGENTS.md exists', async (t) => { assert.ok(fileExists('AGENTS.md')); });
  await t.test('README.md exists', async (t) => { assert.ok(fileExists('README.md')); });
  await t.test('PROJECT_SPEC.md exists', async (t) => { assert.ok(fileExists('PROJECT_SPEC.md')); });
});

test('CBC structure — lib/ directory (~37 files)', async (t) => {
  await t.test('lib/ directory exists', async (t) => { assert.ok(dirExists('lib')); });
  const libFiles = list('lib').filter((f) => f.endsWith('.ts'));
  await t.test(`lib/ has ~37 TypeScript files (actual ${libFiles.length})`, async (t) => {
    assert.ok(libFiles.length >= 30, `expected ~37 lib files, got ${libFiles.length}`);
    assert.ok(libFiles.length <= 45, `expected ~37 lib files, got ${libFiles.length}`);
  });
  for (const f of libFiles) {
    await t.test(`lib/${f} exists`, async (t) => { assert.ok(fileExists(`lib/${f}`)); });
  }
  await t.test('lib/auth.ts exists', async (t) => { assert.ok(fileExists('lib/auth.ts')); });
  await t.test('lib/team-access.ts exists', async (t) => { assert.ok(fileExists('lib/team-access.ts')); });
  await t.test('lib/academic-progress.ts exists', async (t) => { assert.ok(fileExists('lib/academic-progress.ts')); });
});

test('CBC structure — components/ directory (~44 .tsx files)', async (t) => {
  await t.test('components/ directory exists', async (t) => { assert.ok(dirExists('components')); });
  const tsx = list('components').filter((f) => f.endsWith('.tsx'));
  await t.test(`components/ has ~44 .tsx files (actual ${tsx.length})`, async (t) => {
    assert.ok(tsx.length >= 35, `expected ~44 component tsx files, got ${tsx.length}`);
    assert.ok(tsx.length <= 55, `expected ~44 component tsx files, got ${tsx.length}`);
  });
  for (const f of tsx) {
    await t.test(`components/${f} exists`, async (t) => { assert.ok(fileExists(`components/${f}`)); });
  }
  await t.test('components/CourseNavigator.tsx exists', async (t) => { assert.ok(fileExists('components/CourseNavigator.tsx')); });
  await t.test('components/LoginGateway.tsx exists', async (t) => { assert.ok(fileExists('components/LoginGateway.tsx')); });
});

test('CBC structure — app/api/ directory (41 route.ts files)', async (t) => {
  await t.test('app/api/ directory exists', async (t) => { assert.ok(dirExists('app/api')); });
  const routes = [];
  const walkApi = (d) => {
    for (const entry of list(d)) {
      const full = `${d}/${entry}`.replace(/\/+/g, '/');
      if (entry === 'route.ts' && fileExists(full)) routes.push(full);
      else if (dirExists(full)) walkApi(full);
    }
  };
  walkApi('app/api');
  await t.test(`app/api/ has 41 route.ts files (actual ${routes.length})`, async (t) => {
    assert.strictEqual(routes.length, 41, `expected 41 route.ts files, got ${routes.length}`);
  });
  for (const r of routes) await t.test(`route exists: ${r}`, async (t) => { assert.ok(fileExists(r)); });
});

test('CBC structure — app/ directory (~22 page.tsx files)', async (t) => {
  await t.test('app/ directory exists', async (t) => { assert.ok(dirExists('app')); });
  const pages = [];
  const walkPages = (d) => {
    for (const entry of list(d)) {
      const full = `${d}/${entry}`.replace(/\/+/g, '/');
      if (entry === 'page.tsx' && fileExists(full)) pages.push(full);
      else if (dirExists(full)) walkPages(full);
    }
  };
  walkPages('app');
  await t.test(`app/ has ~22 page.tsx files (actual ${pages.length})`, async (t) => {
    assert.ok(pages.length >= 18, `expected ~22 page.tsx files, got ${pages.length}`);
    assert.ok(pages.length <= 28, `expected ~22 page.tsx files, got ${pages.length}`);
  });
  for (const p of pages) await t.test(`page exists: ${p}`, async (t) => { assert.ok(fileExists(p)); });
  await t.test('app/page.tsx (landing page) exists', async (t) => { assert.ok(fileExists('app/page.tsx')); });
});

test('CBC structure — supabase/migrations/ (21 migration files)', async (t) => {
  await t.test('supabase/ directory exists', async (t) => { assert.ok(dirExists('supabase')); });
  await t.test('supabase/migrations/ directory exists', async (t) => { assert.ok(dirExists('supabase/migrations')); });
  const migrations = list('supabase/migrations').filter((f) => f.endsWith('.sql')).sort();
  await t.test(`supabase/migrations/ has 21 migration files (actual ${migrations.length})`, async (t) => {
    assert.strictEqual(migrations.length, 21, `expected 21 migrations, got ${migrations.length}`);
  });
  for (const m of migrations) await t.test(`migration exists: ${m}`, async (t) => { assert.ok(fileExists(`supabase/migrations/${m}`)); });
  await t.test('all migrations are .sql files', async (t) => {
    const nonSql = list('supabase/migrations').filter((f) => !f.endsWith('.sql'));
    assert.strictEqual(nonSql.length, 0, `unexpected non-sql migration entries: ${nonSql.join(', ')}`);
  });
  await t.test('supabase/ROLLBACK.md exists', async (t) => { assert.ok(fileExists('supabase/ROLLBACK.md')); });
});

test('CBC structure — data/, public/, scripts/, tests/, ops/, audit-evidence/', async (t) => {
  await t.test('data/ directory exists', async (t) => { assert.ok(dirExists('data')); });
  const data = list('data').filter((f) => f.endsWith('.json'));
  await t.test(`data/ has curriculum JSONs (actual ${data.length})`, async (t) => { assert.ok(data.length >= 1); });
  for (const f of data) await t.test(`data/${f} exists`, async (t) => { assert.ok(fileExists(`data/${f}`)); });
  await t.test('curriculum JSONs are parseable', async (t) => {
    for (const f of data) assert.doesNotThrow(() => JSON.parse(read(`data/${f}`)), `data/${f} is valid JSON`);
  });
  await t.test('public/ directory exists', async (t) => { assert.ok(dirExists('public')); });
  await t.test('public/static assets exist', async (t) => {
    assert.ok(fileExists('public/code-blue-logo.jpg'));
    assert.ok(fileExists('public/cbc-transcript-cover.jpg'));
    assert.ok(fileExists('public/cbc-transcript-end.jpg'));
  });
  await t.test('public/fonts/ directory exists', async (t) => { assert.ok(dirExists('public/fonts')); });
  await t.test('scripts/ directory exists', async (t) => { assert.ok(dirExists('scripts')); });
  await t.test('scripts/lab-preflight.mjs exists', async (t) => { assert.ok(fileExists('scripts/lab-preflight.mjs')); });
  await t.test('tests/ directory exists', async (t) => { assert.ok(dirExists('tests')); });
  await t.test('ops/ directory exists', async (t) => { assert.ok(dirExists('ops')); });
  await t.test('audit-evidence/ directory exists', async (t) => { assert.ok(dirExists('audit-evidence')); });
  await t.test('.github/ directory exists', async (t) => { assert.ok(dirExists('.github')); });
  await t.test('licenses/ directory exists', async (t) => { assert.ok(dirExists('licenses')); });
});

test('CBC structure — cross-feature import analysis and dead code', async (t) => {
  await t.test('lib/auth.ts imports from lib/team-access.ts (leak detection)', async (t) => {
    const auth = read('lib/auth.ts');
    assert.ok(/team-access/.test(auth), 'lib/auth.ts references lib/team-access.ts');
  });
  await t.test('App Router immutability: no app/features/ directory', async (t) => {
    assert.ok(!dirExists('app/features'), 'app/features/ must not exist');
  });
  await t.test('Dead code: components/CourseNavigator.tsx not imported anywhere', async (t) => {
    assert.ok(fileExists('components/CourseNavigator.tsx'));
    assert.strictEqual(countImportOf('CourseNavigator'), 0, 'CourseNavigator.tsx must have zero source imports');
  });
  await t.test('Dead code: components/LoginGateway.tsx not imported anywhere', async (t) => {
    assert.ok(fileExists('components/LoginGateway.tsx'));
    assert.strictEqual(countImportOf('LoginGateway'), 0, 'LoginGateway.tsx must have zero source imports');
  });
  await t.test('Dead code: lib/academic-progress.ts dead functions not called', async (t) => {
    const prog = read('lib/academic-progress.ts');
    assert.ok(/export function parseAcademicProgress/.test(prog), 'parseAcademicProgress defined');
    assert.ok(/export function serializeAcademicProgress/.test(prog), 'serializeAcademicProgress defined');
    let calls = 0;
    for (const f of sourceFiles()) {
      if (f.endsWith('lib/academic-progress.ts')) continue;
      if (/parseAcademicProgress\(/.test(read(f))) calls += 1;
      if (/serializeAcademicProgress\(/.test(read(f))) calls += 1;
    }
    assert.strictEqual(calls, 0, 'dead functions must not be called outside their definition');
  });
});

test('CBC structure — orphaned tables (zero .from() references)', async (t) => {
  const tables = ['creators', 'member_roles', 'profiles', 'resource_files', 'security_rate_limits', 'topics'];
  for (const table of tables) {
    await t.test(`orphaned table ${table} has zero .from() references`, async (t) => {
      assert.strictEqual(countFromRefs(table), 0, `${table} must have zero .from() references`);
    });
  }
});
