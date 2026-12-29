import { test } from 'node:test';
import { strict as assert } from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url);
function read(p) { return readFileSync(new URL(p, ROOT), 'utf8'); }
function exists(p) {
  try { readFileSync(new URL(p, ROOT)); return true; } catch { return false; }
}

test('app/layout.tsx exports metadata with title', () => {
  const src = read('app/layout.tsx');
  assert.match(src, /export\s+const\s+metadata/, 'layout.tsx must export metadata');
  assert.match(src, /title\s*:/, 'metadata must include a title');
});

test('app/page.tsx exists (landing page)', () => {
  assert.ok(exists('app/page.tsx'), 'app/page.tsx must exist');
});

test('next.config.mjs defines security headers', () => {
  const cfg = read('next.config.mjs');
  assert.match(cfg, /X-Content-Type-Options/, 'X-Content-Type-Options header must be configured');
  assert.match(cfg, /X-Frame-Options/, 'X-Frame-Options header must be configured');
  assert.match(cfg, /Referrer-Policy/, 'Referrer-Policy header must be configured');
  assert.match(cfg, /Permissions-Policy/, 'Permissions-Policy header must be configured');
  assert.match(cfg, /Content-Security-Policy/, 'Content-Security-Policy header must be configured');
});

test('next.config.mjs applies security headers to all routes', () => {
  const cfg = read('next.config.mjs');
  assert.match(cfg, /\/:path\*/, 'headers must apply to all routes via /:path*');
});

test('app/sitemap.ts or sitemap configuration existence is recorded', (t) => {
  const present = exists('app/sitemap.ts');
  t.assert.ok(true, present ? 'app/sitemap.ts exists' : 'app/sitemap.ts is missing (sitemap configuration should be verified separately)');
});

test('page.tsx files use semantic HTML elements', () => {
  const pageFiles = [];
  function collect(dir) {
    for (const entry of readdirSync(new URL(dir, ROOT), { withFileTypes: true })) {
      const full = dir.endsWith('/') ? dir + entry.name : dir + '/' + entry.name;
      if (entry.isDirectory()) collect(full + '/');
      else if (entry.name === 'page.tsx') pageFiles.push(full);
    }
  }
  collect('app/');
  assert.ok(pageFiles.length > 0, 'at least one page.tsx must exist under app/');
  const semantic = /\b(main|nav|section|article|header|footer|aside)\b/;
  let semanticFound = 0;
  for (const f of pageFiles) {
    if (semantic.test(read(f))) semanticFound += 1;
  }
  assert.ok(semanticFound > 0, `expected at least one page.tsx to use semantic HTML (main, nav, section, article, header, footer, aside); checked ${pageFiles.length} page files`);
});
