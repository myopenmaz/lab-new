import { test } from 'node:test';
import { strict as assert } from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url);
function read(p) { return readFileSync(new URL(p, ROOT), 'utf8'); }
function parseJson(p) { return JSON.parse(read(p)); }

test('package.json lists heavy client bundle dependency pdf-lib', () => {
  const pkg = parseJson('package.json');
  const deps = pkg.dependencies || {};
  assert.ok(deps['pdf-lib'], 'pdf-lib must be declared in dependencies');
  assert.match(String(deps['pdf-lib']), /\d/, 'pdf-lib must have a version');
});

test('package.json lists heavy client bundle dependency @pdf-lib/fontkit', () => {
  const pkg = parseJson('package.json');
  const deps = pkg.dependencies || {};
  assert.ok(deps['@pdf-lib/fontkit'], '@pdf-lib/fontkit must be declared in dependencies');
  assert.match(String(deps['@pdf-lib/fontkit']), /\d/, '@pdf-lib/fontkit must have a version');
});

test('package.json lists heavy client bundle dependency pdfjs-dist', () => {
  const pkg = parseJson('package.json');
  const deps = pkg.dependencies || {};
  assert.ok(deps['pdfjs-dist'], 'pdfjs-dist must be declared in dependencies');
  assert.match(String(deps['pdfjs-dist']), /\d/, 'pdfjs-dist must have a version');
});

test('PDF branding library files exist', () => {
  for (const p of ['lib/pdf-brand.ts', 'lib/pdf-brand-assets.ts', 'lib/pdf-latin-font.ts']) {
    assert.doesNotThrow(() => read(p), `expected ${p} to exist`);
  }
});

test('lib/pdf-brand.ts imports pdf-lib and @pdf-lib/fontkit', () => {
  const src = read('lib/pdf-brand.ts');
  assert.match(src, /from ['"]pdf-lib['"]/, 'pdf-brand.ts must import pdf-lib');
  assert.match(src, /from ['"]@pdf-lib\/fontkit['"]/, 'pdf-brand.ts must import @pdf-lib/fontkit');
});

test('lib/pdf-brand.ts imports embedded brand assets and latin font', () => {
  const src = read('lib/pdf-brand.ts');
  assert.match(src, /from ['"]\.\/pdf-brand-assets['"]/, 'pdf-brand.ts must import pdf-brand-assets');
  assert.match(src, /from ['"]\.\/pdf-latin-font['"]/, 'pdf-brand.ts must import pdf-latin-font');
});

test('wrangler.jsonc exists and sets compatibility_flags with nodejs_compat', () => {
  const wrangler = read('wrangler.jsonc');
  assert.match(wrangler, /"compatibility_flags"\s*:\s*\[/, 'wrangler.jsonc must define compatibility_flags');
  assert.match(wrangler, /"nodejs_compat"/, 'compatibility_flags must include nodejs_compat');
});

test('wrangler.jsonc sets compatibility_date', () => {
  const wrangler = read('wrangler.jsonc');
  assert.match(wrangler, /"compatibility_date"\s*:\s*"\d{4}-\d{2}-\d{2}"/, 'compatibility_date must be set');
});

test('package.json lists vinext dependency (Next.js on Workers deployment)', () => {
  const pkg = parseJson('package.json');
  assert.ok(pkg.dependencies && pkg.dependencies.vinext, 'vinext must be declared in dependencies');
  assert.match(String(pkg.dependencies.vinext), /\d/, 'vinext must have a version');
});
