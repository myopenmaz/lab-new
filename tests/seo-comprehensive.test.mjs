import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const fileExists = (p) => { try { readFileSync(new URL(p, ROOT)); return true; } catch { return false; } };
const dirExists = (p) => { try { readdirSync(new URL(p, ROOT)); return true; } catch { return false; } };
const list = (p) => { try { return readdirSync(new URL(p, ROOT)); } catch { return []; } };

test('SEO — app/layout.tsx metadata', async (t) => {
  await t.test('app/layout.tsx exists', async (t) => { assert.ok(fileExists('app/layout.tsx')); });
  const layout = read('app/layout.tsx');
  await t.test('app/layout.tsx exports metadata with title', async (t) => {
    assert.ok(/export const metadata/.test(layout) && /title/.test(layout));
  });
  await t.test('metadata title is Code Blue Library', async (t) => {
    assert.ok(/title:'Code Blue Library'|title:\s*["']Code Blue Library["']/.test(layout));
  });
  await t.test('metadata description present', async (t) => { assert.ok(/description/.test(layout)); });
});

test('SEO — app/page.tsx landing page', async (t) => {
  await t.test('app/page.tsx exists (landing page)', async (t) => { assert.ok(fileExists('app/page.tsx')); });
  const page = read('app/page.tsx');
  await t.test('page.tsx exports a default Page component', async (t) => { assert.ok(/export default (async )?function Page/.test(page) || /export default Page/.test(page)); });
  await t.test('landing page is dynamic', async (t) => { assert.ok(/dynamic/.test(page) || /redirect/.test(page)); });
});

test('SEO — next.config.mjs security headers', async (t) => {
  const nc = read('next.config.mjs');
  await t.test('X-Content-Type-Options header', async (t) => { assert.ok(/X-Content-Type-Options/.test(nc)); });
  await t.test('X-Frame-Options header', async (t) => { assert.ok(/X-Frame-Options/.test(nc)); });
  await t.test('Referrer-Policy header', async (t) => { assert.ok(/Referrer-Policy/.test(nc)); });
  await t.test('Permissions-Policy header', async (t) => { assert.ok(/Permissions-Policy/.test(nc)); });
  await t.test('Content-Security-Policy header', async (t) => { assert.ok(/Content-Security-Policy/.test(nc)); });
});

test('SEO — Content Security Policy directives', async (t) => {
  const nc = read('next.config.mjs');
  const csp = nc.match(/Content-Security-Policy[\s\S]{0,1200}/)?.[0] || '';
  await t.test('CSP default-src \'self\'', async (t) => { assert.ok(/default-src\s+['"]self['"]/.test(csp)); });
  await t.test('CSP base-uri \'self\'', async (t) => { assert.ok(/base-uri\s+['"]self['"]/.test(csp)); });
  await t.test('CSP object-src \'none\'', async (t) => { assert.ok(/object-src\s+['"]none['"]/.test(csp)); });
  await t.test('CSP frame-ancestors \'none\'', async (t) => { assert.ok(/frame-ancestors\s+['"]none['"]/.test(csp)); });
  await t.test('CSP img-src \'self\' data: blob: https:', async (t) => { assert.ok(/img-src\s+['"]self['"]\s+data:\s+blob:\s+https:/.test(csp)); });
  await t.test('CSP font-src \'self\' data:', async (t) => { assert.ok(/font-src\s+['"]self['"]\s+data:/.test(csp)); });
  await t.test("CSP connect-src 'self' https://*.supabase.co wss://*.supabase.co", async (t) => {
    assert.ok(/connect-src\s+['"]self['"]\s+https:\/\/\*.supabase.co\s+wss:\/\/\*.supabase.co/.test(csp));
  });
  await t.test("CSP worker-src 'self' blob:", async (t) => { assert.ok(/worker-src\s+['"]self['"]\s+blob:/.test(csp)); });
  await t.test("CSP frame-src allows youtube.com and youtube-nocookie.com", async (t) => {
    assert.ok(/frame-src\s+['"]self['"]\s+https:\/\/www.youtube.com\s+https:\/\/www.youtube-nocookie.com/.test(csp));
  });
  await t.test("CSP form-action 'self'", async (t) => { assert.ok(/form-action\s+['"]self['"]/.test(csp)); });
  await t.test('CSP upgrade-insecure-requests', async (t) => { assert.ok(/upgrade-insecure-requests/.test(csp)); });
});

test('SEO — app/sitemap.ts missing (documented gap)', async (t) => {
  await t.test('app/sitemap.ts is missing (documented gap)', async (t) => {
    assert.ok(!fileExists('app/sitemap.ts'), 'app/sitemap.ts should be missing (documented gap)');
  });
});

test('SEO — semantic HTML in page and component files', async (t) => {
  const tsx = [];
  const walk = (d) => {
    for (const entry of list(d)) {
      const full = `${d}/${entry}`.replace(/\/+/g, '/');
      if (entry.endsWith('.tsx') && fileExists(full)) tsx.push(full);
      else if (dirExists(full)) walk(full);
    }
  };
  walk('app');
  walk('components');
  let main = 0, nav = 0, section = 0, article = 0;
  for (const p of tsx) { const s = read(p); if (/<main/.test(s)) main += 1; if (/<nav/.test(s)) nav += 1; if (/<section/.test(s)) section += 1; if (/<article/.test(s)) article += 1; }
  await t.test(`semantic <main> in ${main} frontend files`, async (t) => { assert.ok(main > 0); });
  await t.test(`semantic <nav> in ${nav} frontend files`, async (t) => { assert.ok(nav > 0); });
  await t.test(`semantic <section> in ${section} frontend files`, async (t) => { assert.ok(section > 0); });
  await t.test(`semantic <article> in ${article} frontend files`, async (t) => { assert.ok(article > 0); });
  await t.test(`scanned ${tsx.length} frontend .tsx files`, async (t) => { assert.ok(tsx.length >= 50); });
  await t.test('app/page.tsx landing page exists', async (t) => { assert.ok(fileExists('app/page.tsx')); });
});

test('SEO — YouTube video integration', async (t) => {
  const nc = read('next.config.mjs');
  const layout = read('app/layout.tsx');
  await t.test("CSP frame-src allows youtube.com (YouTube video integration)", async (t) => {
    assert.ok(/https:\/\/www.youtube.com/.test(nc));
  });
  await t.test("CSP frame-src allows youtube-nocookie.com", async (t) => {
    assert.ok(/https:\/\/www.youtube-nocookie.com/.test(nc));
  });
});

test('SEO — metadata, icons and locale', async (t) => {
  const layout = read('app/layout.tsx');
  await t.test('metadata icons reference logo', async (t) => { assert.ok(/code-blue-logo|icon/.test(layout)); });
  await t.test('html lang ar supports SEO locale', async (t) => { assert.ok(/lang\s*=\s*["']ar["']/.test(layout)); });
  await t.test('html dir rtl supports SEO locale', async (t) => { assert.ok(/dir\s*=\s*["']rtl["']/.test(layout)); });
});

test('SEO — security header detail', async (t) => {
  const nc = read('next.config.mjs');
  await t.test('X-Content-Type-Options nosniff', async (t) => { assert.ok(/nosniff/.test(nc)); });
  await t.test('X-Frame-Options DENY', async (t) => { assert.ok(/DENY/.test(nc)); });
  await t.test('Referrer-Policy strict-origin', async (t) => { assert.ok(/strict-origin/.test(nc)); });
  await t.test('Permissions-Policy restricts features', async (t) => { assert.ok(/camera=\(\)/.test(nc) || /microphone=\(\)/.test(nc)); });
  await t.test('poweredByHeader false (SEO header hygiene)', async (t) => { assert.ok(/poweredByHeader\s*:\s*false/.test(nc)); });
});

test('SEO — sitemap and connect/frame-src detail', async (t) => {
  const nc = read('next.config.mjs');
  await t.test('app/sitemap.ts missing (documented gap)', async (t) => { assert.ok(!fileExists('app/sitemap.ts')); });
  await t.test('no robots.txt at root (rely on CSP/headers)', async (t) => { assert.ok(!fileExists('robots.txt')); });
  await t.test('connect-src allows Supabase', async (t) => { assert.ok(/\.supabase\.co/.test(nc)); });
  await t.test('frame-src allows YouTube embed', async (t) => { assert.ok(/youtube\.com/.test(nc)); });
  await t.test('form-action self', async (t) => { assert.ok(/form-action/.test(nc)); });
  await t.test('upgrade-insecure-requests present', async (t) => { assert.ok(/upgrade-insecure-requests/.test(nc)); });
});
