import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const readBuf = (p) => readFileSync(new URL(p, ROOT));
const fileExists = (p) => { try { readFileSync(new URL(p, ROOT)); return true; } catch { return false; } };
const dirExists = (p) => { try { readdirSync(new URL(p, ROOT)); return true; } catch { return false; } };

test('Performance — package.json dependencies (PDF stack)', async (t) => {
  const pkg = JSON.parse(read('package.json'));
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  await t.test('package.json has pdf-lib dependency', async (t) => { assert.ok('pdf-lib' in deps); });
  await t.test('package.json has @pdf-lib/fontkit dependency', async (t) => { assert.ok('@pdf-lib/fontkit' in deps); });
  await t.test('package.json has pdfjs-dist dependency', async (t) => { assert.ok('pdfjs-dist' in deps); });
  await t.test('package.json has vinext dependency', async (t) => { assert.ok('vinext' in deps); });
  await t.test('pdf-lib version declared', async (t) => { assert.ok(String(deps['pdf-lib']).length > 0); });
  await t.test('@pdf-lib/fontkit version declared', async (t) => { assert.ok(String(deps['@pdf-lib/fontkit']).length > 0); });
  await t.test('pdfjs-dist version declared', async (t) => { assert.ok(String(deps['pdfjs-dist']).length > 0); });
  await t.test('vinext version declared', async (t) => { assert.ok(String(deps['vinext']).length > 0); });
  await t.test('heavy PDF dependencies are present (client bundle concern)', async (t) => {
    assert.ok('pdf-lib' in deps && 'pdfjs-dist' in deps && '@pdf-lib/fontkit' in deps);
  });
  await t.test('next dependency declared', async (t) => { assert.ok('next' in deps); });
  await t.test('react dependency declared', async (t) => { assert.ok('react' in deps); });
  await t.test('no Supabase dependencies declared', async (t) => { assert.ok(!('@supabase/supabase-js' in deps)); assert.ok(!('@supabase/ssr' in deps)); });
});

test('Performance — embedded PDF assets and font sizes', async (t) => {
  await t.test('lib/pdf-brand.ts exists (~5.7KB)', async (t) => {
    assert.ok(fileExists('lib/pdf-brand.ts'));
    const size = readBuf('lib/pdf-brand.ts').byteLength;
    assert.ok(size > 4000 && size < 9000, `pdf-brand.ts size ${size} bytes, expected ~5.7KB`);
  });
  await t.test('lib/pdf-brand-assets.ts exists (~650KB embedded assets)', async (t) => {
    assert.ok(fileExists('lib/pdf-brand-assets.ts'));
    const size = readBuf('lib/pdf-brand-assets.ts').byteLength;
    assert.ok(size > 500000 && size < 900000, `pdf-brand-assets.ts size ${size} bytes, expected ~650KB`);
  });
  await t.test('lib/pdf-latin-font.ts exists (~120KB embedded font)', async (t) => {
    assert.ok(fileExists('lib/pdf-latin-font.ts'));
    const size = readBuf('lib/pdf-latin-font.ts').byteLength;
    assert.ok(size > 80000 && size < 180000, `pdf-latin-font.ts size ${size} bytes, expected ~120KB`);
  });
  await t.test('lib/pdf-range.ts exists', async (t) => { assert.ok(fileExists('lib/pdf-range.ts')); });
  await t.test('combined embedded PDF assets exceed 600KB', async (t) => {
    const total = readBuf('lib/pdf-brand.ts').byteLength + readBuf('lib/pdf-brand-assets.ts').byteLength + readBuf('lib/pdf-latin-font.ts').byteLength;
    assert.ok(total > 600000, `combined embedded assets ${total} bytes`);
  });
  await t.test('pdf-brand.ts exports branding functions', async (t) => {
    const src = read('lib/pdf-brand.ts');
    assert.ok(/export (async )?function|export const|export \{/.test(src), 'pdf-brand.ts exports symbols');
  });
});

test('Performance — wrangler.jsonc compatibility and limits', async (t) => {
  const wr = JSON.parse(read('wrangler.jsonc'));
  await t.test('wrangler.jsonc has compatibility_flags', async (t) => { assert.ok(Array.isArray(wr.compatibility_flags)); });
  await t.test('wrangler.jsonc compatibility_flags includes nodejs_compat', async (t) => {
    assert.ok(wr.compatibility_flags.includes('nodejs_compat'));
  });
  await t.test('wrangler.jsonc has compatibility_date', async (t) => { assert.ok(typeof wr.compatibility_date === 'string' && wr.compatibility_date.length > 0); });
  await t.test('Worker 10ms CPU limit consideration — nodejs_compat present', async (t) => {
    assert.ok(wr.compatibility_flags.includes('nodejs_compat'), 'nodejs_compat required for heavier worker code');
  });
  await t.test('wrangler.jsonc main entry defined', async (t) => { assert.ok(typeof wr.main === 'string'); });
});

test('Performance — tsconfig strictness and modules', async (t) => {
  const ts = JSON.parse(read('tsconfig.json'));
  const co = ts.compilerOptions;
  await t.test('tsconfig.json strict: false (non-strict)', async (t) => { assert.strictEqual(co.strict, false); });
  await t.test('tsconfig.json isolatedModules: true', async (t) => { assert.strictEqual(co.isolatedModules, true); });
  await t.test('tsconfig.json noEmit: true', async (t) => { assert.strictEqual(co.noEmit, true); });
  await t.test('tsconfig.json esModuleInterop: true', async (t) => { assert.strictEqual(co.esModuleInterop, true); });
  await t.test('tsconfig.json skipLibCheck: true', async (t) => { assert.strictEqual(co.skipLibCheck, true); });
  await t.test('tsconfig include covers ts/tsx sources', async (t) => { assert.ok(Array.isArray(ts.include) && ts.include.some((i) => String(i).includes('*.ts'))); });
});

test('Performance — next.config.mjs flags', async (t) => {
  const nc = read('next.config.mjs');
  await t.test('next.config.mjs reactStrictMode: true', async (t) => { assert.ok(/reactStrictMode\s*:\s*true/.test(nc)); });
  await t.test('next.config.mjs poweredByHeader: false', async (t) => { assert.ok(/poweredByHeader\s*:\s*false/.test(nc)); });
  await t.test('next.config.mjs defines security headers', async (t) => { assert.ok(/Content-Security-Policy/.test(nc)); });
});

test('Performance — package.json scripts', async (t) => {
  const pkg = JSON.parse(read('package.json'));
  const scripts = pkg.scripts;
  await t.test('build script: vite build', async (t) => { assert.strictEqual(scripts.build, 'vite build'); });
  await t.test('typecheck script: next typegen && tsc --noEmit', async (t) => { assert.strictEqual(scripts.typecheck, 'next typegen && tsc --noEmit'); });
  await t.test('test script uses --experimental-strip-types', async (t) => { assert.ok(String(scripts.test).includes('--experimental-strip-types')); });
  await t.test('test script targets tests/*.test.mjs', async (t) => { assert.ok(String(scripts.test).includes('tests/*.test.mjs')); });
  await t.test('dev script present', async (t) => { assert.ok(typeof scripts.dev === 'string'); });
  await t.test('cf:deploy script present', async (t) => { assert.ok(typeof scripts['cf:deploy'] === 'string'); });
});

test('Performance — bundle and worker concerns', async (t) => {
  await t.test('Client bundle size concern: pdf-lib + fontkit + pdfjs-dist are heavy', async (t) => {
    const pkg = JSON.parse(read('package.json'));
    const deps = { ...pkg.dependencies };
    assert.ok('pdf-lib' in deps && '@pdf-lib/fontkit' in deps && 'pdfjs-dist' in deps);
  });
  await t.test('Worker 10ms CPU limit consideration', async (t) => {
    const wr = JSON.parse(read('wrangler.jsonc'));
    assert.ok(wr.compatibility_flags.includes('nodejs_compat'));
  });
  await t.test('pdf-lib embedded assets increase bundle size', async (t) => {
    const size = readBuf('lib/pdf-brand-assets.ts').byteLength;
    assert.ok(size > 500000, 'large embedded asset bundle');
  });
  await t.test('pdf-latin-font embedded font increases bundle size', async (t) => {
    const size = readBuf('lib/pdf-latin-font.ts').byteLength;
    assert.ok(size > 80000, 'large embedded font bundle');
  });
});

test('Performance — package.json type and devDependencies', async (t) => {
  const pkg = JSON.parse(read('package.json'));
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  await t.test('package.json type: module', async (t) => { assert.strictEqual(pkg.type, 'module'); });
  await t.test('devDependencies section present', async (t) => { assert.ok(pkg.devDependencies && typeof pkg.devDependencies === 'object'); });
  await t.test('typescript devDependency', async (t) => { assert.ok('typescript' in pkg.devDependencies); });
  await t.test('vite devDependency', async (t) => { assert.ok('vite' in pkg.devDependencies); });
  await t.test('wrangler devDependency', async (t) => { assert.ok('wrangler' in pkg.devDependencies); });
  await t.test('react-dom dependency', async (t) => { assert.ok('react-dom' in deps); });
  await t.test('next dependency version declared', async (t) => { assert.ok(String(deps['next']).length > 0); });
});

test('Performance — wrangler R2, observability and entry', async (t) => {
  const wr = JSON.parse(read('wrangler.jsonc'));
  await t.test('wrangler r2_buckets defined', async (t) => { assert.ok(Array.isArray(wr.r2_buckets)); });
  await t.test('wrangler r2 bucket CBC_FILES bound', async (t) => { assert.ok(wr.r2_buckets.some((b) => b.binding === 'CBC_FILES')); });
  await t.test('wrangler observability enabled', async (t) => { assert.ok(wr.observability && wr.observability.enabled === true); });
  await t.test('wrangler account_id set', async (t) => { assert.ok(typeof wr.account_id === 'string' && wr.account_id.length > 0); });
  await t.test('wrangler workers_dev true', async (t) => { assert.strictEqual(wr.workers_dev, true); });
  await t.test('wrangler main entry defined', async (t) => { assert.ok(typeof wr.main === 'string' && wr.main.length > 0); });
});

test('Performance — lib/pdf-range.ts and R2/security modules', async (t) => {
  await t.test('lib/pdf-range.ts exists', async (t) => { assert.ok(fileExists('lib/pdf-range.ts')); });
  await t.test('lib/r2.ts exists (R2 operations)', async (t) => { assert.ok(fileExists('lib/r2.ts')); });
  await t.test('lib/security-rate-limit.ts exists', async (t) => { assert.ok(fileExists('lib/security-rate-limit.ts')); });
  await t.test('pdf-range.ts is small (range-request helper)', async (t) => {
    const size = readBuf('lib/pdf-range.ts').byteLength;
    assert.ok(size < 2000, `pdf-range.ts ${size} bytes`);
  });
});

test('Performance — next.config poweredByHeader and bundle note', async (t) => {
  const nc = read('next.config.mjs');
  await t.test('poweredByHeader false reduces header leakage', async (t) => { assert.ok(/poweredByHeader\s*:\s*false/.test(nc)); });
  await t.test('PDF stack increases client bundle size (documented concern)', async (t) => {
    const pkg = JSON.parse(read('package.json'));
    const deps = pkg.dependencies;
    const heavy = ['pdf-lib', '@pdf-lib/fontkit', 'pdfjs-dist'].filter((d) => d in deps);
    assert.strictEqual(heavy.length, 3);
  });
  await t.test('next.config defines security headers for performance/privacy', async (t) => { assert.ok(/Content-Security-Policy/.test(nc)); });
});
