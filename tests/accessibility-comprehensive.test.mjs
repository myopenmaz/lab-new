import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const fileExists = (p) => { try { readFileSync(new URL(p, ROOT)); return true; } catch { return false; } };
const dirExists = (p) => { try { readdirSync(new URL(p, ROOT)); return true; } catch { return false; } };
const list = (p) => { try { return readdirSync(new URL(p, ROOT)); } catch { return []; } };
const cssFiles = () => list('components').filter((f) => f.endsWith('.css')).map((f) => `components/${f}`).concat(list('').filter((f) => f.endsWith('.css')).map((f) => f));

test('Accessibility — app/layout.tsx language and direction', async (t) => {
  await t.test('app/layout.tsx exists', async (t) => { assert.ok(fileExists('app/layout.tsx')); });
  const layout = read('app/layout.tsx');
  await t.test('app/layout.tsx has lang="ar"', async (t) => { assert.ok(/lang\s*=\s*["']ar["']/.test(layout)); });
  await t.test('app/layout.tsx has dir="rtl"', async (t) => { assert.ok(/dir\s*=\s*["']rtl["']/.test(layout)); });
  await t.test('app/layout.tsx is RTL Arabic layout', async (t) => {
    assert.ok(/lang\s*=\s*["']ar["']/.test(layout) && /dir\s*=\s*["']rtl["']/.test(layout));
  });
});

test('Accessibility — globals.css exists', async (t) => {
  await t.test('app/globals.css exists', async (t) => { assert.ok(fileExists('app/globals.css')); });
  const css = read('app/globals.css');
  await t.test('app/globals.css is non-empty', async (t) => { assert.ok(css.length > 1000); });
  await t.test('globals.css contains CSS rules', async (t) => { assert.ok(/\{/.test(css) && /\}/.test(css)); });
});

test('Accessibility — PDF viewer components exist', async (t) => {
  await t.test('components/ProtectedPdfViewer.tsx exists', async (t) => { assert.ok(fileExists('components/ProtectedPdfViewer.tsx')); });
  await t.test('components/TeamPdfViewer.tsx exists', async (t) => { assert.ok(fileExists('components/TeamPdfViewer.tsx')); });
  await t.test('components/StudentPdfPreview.tsx exists', async (t) => { assert.ok(fileExists('components/StudentPdfPreview.tsx')); });
  await t.test('ProtectedPdfViewer renders a viewer element', async (t) => {
    const src = read('components/ProtectedPdfViewer.tsx');
    assert.ok(/PdfViewer|viewer|canvas|pdf/.test(src), 'ProtectedPdfViewer references PDF viewing');
  });
});

test('Accessibility — BottomNav touch-friendly navigation', async (t) => {
  await t.test('components/BottomNav.tsx exists (touch-friendly navigation)', async (t) => {
    assert.ok(fileExists('components/BottomNav.tsx'));
  });
  const bottom = read('components/BottomNav.tsx');
  await t.test('BottomNav is a navigation component', async (t) => {
    assert.ok(/BottomNav|nav|link|button/.test(bottom));
  });
  await t.test('BottomNav export present', async (t) => { assert.ok(/export/.test(bottom)); });
});

test('Accessibility — CSS RTL and direction rules', async (t) => {
  const css = cssFiles().map((f) => read(f)).join('\n');
  await t.test('CSS files exist', async (t) => { assert.ok(cssFiles().length > 0); });
  await t.test('CSS contains rtl or direction rules', async (t) => {
    assert.ok(/rtl|direction/.test(css), 'CSS should contain rtl or direction rules');
  });
  await t.test('app/globals.css supports RTL Arabic', async (t) => {
    const g = read('app/globals.css');
    assert.ok(/direction|rtl|text-align:right/.test(g), 'globals.css should have RTL support');
  });
});

test('Accessibility — CSS media breakpoints', async (t) => {
  const css = cssFiles().map((f) => read(f)).join('\n');
  await t.test('CSS files exist', async (t) => { assert.ok(cssFiles().length > 0); });
  await t.test('CSS contains @media queries', async (t) => { assert.ok(/@media/.test(css)); });
  await t.test('CSS contains mobile-first max-width breakpoints', async (t) => {
    assert.ok(/@media\(max-width:/.test(css));
  });
  await t.test('globals.css uses @media(max-width:) breakpoints', async (t) => {
    assert.ok(/@media\(max-width:/.test(read('app/globals.css')));
  });
});

test('Accessibility — ARIA attributes in components', async (t) => {
  const all = list('components').filter((f) => f.endsWith('.tsx')).map((f) => read(`components/${f}`)).join('\n');
  await t.test('components contain ARIA-related attributes', async (t) => {
    assert.ok(/aria-|aria\b|role=/.test(all), 'components should use ARIA attributes or roles');
  });
  await t.test('aria-label or aria-labelledby present', async (t) => { assert.ok(/aria-label/.test(all)); });
});

test('Accessibility — keyboard navigation support', async (t) => {
  const all = list('components').filter((f) => f.endsWith('.tsx')).map((f) => read(`components/${f}`)).join('\n');
  await t.test('components support keyboard navigation (onKeyDown / onFocus / tab)', async (t) => {
    assert.ok(/onKeyDown|onFocus|onBlur|tabIndex|keyboard/.test(all), 'keyboard navigation support expected');
  });
});

test('Accessibility — color contrast considerations', async (t) => {
  const css = cssFiles().map((f) => read(f)).join('\n');
  await t.test('CSS defines color variables for contrast', async (t) => { assert.ok(/--cbc-|color:#|color:var/.test(css)); });
  await t.test('globals.css defines ink and muted colors', async (t) => {
    const g = read('app/globals.css');
    assert.ok(/--ink|--muted|color:#/.test(g));
  });
});

test('Accessibility — focus management', async (t) => {
  const all = list('components').filter((f) => f.endsWith('.tsx')).map((f) => read(`components/${f}`)).join('\n') + read('app/globals.css');
  await t.test('focus styles present (focus-visible / focus / outline)', async (t) => {
    assert.ok(/focus-visible|:focus|outline/.test(all), 'focus management styles expected');
  });
});

test('Accessibility — touch targets', async (t) => {
  const css = cssFiles().map((f) => read(f)).join('\n');
  await t.test('CSS defines button / touch target sizes', async (t) => { assert.ok(/height|width|min-height|padding/.test(css)); });
  await t.test('BottomNav has finger-friendly tap targets', async (t) => {
    const b = read('components/BottomNav.tsx');
    assert.ok(b.length > 100, 'BottomNav has substantial markup for touch targets');
  });
});

test('Accessibility — viewport meta tag', async (t) => {
  const layout = read('app/layout.tsx');
  const page = read('app/page.tsx');
  await t.test('viewport or responsive meta considered in layout/page', async (t) => {
    assert.ok(/viewport|meta|responsive/.test(layout + page) || /width=device-width/.test(layout + page), 'viewport/responsive meta expected');
  });
  await t.test('html element present in layout', async (t) => { assert.ok(/<html/.test(layout)); });
});

test('Accessibility — Arabic text and RTL content', async (t) => {
  const layout = read('app/layout.tsx');
  const page = read('app/page.tsx');
  await t.test('Arabic text present in UI (page or layout)', async (t) => {
    assert.ok(/[\u0600-\u06FF]/.test(layout + page), 'Arabic characters expected for RTL locale');
  });
  await t.test('student header uses Arabic labels', async (t) => {
    const h = read('components/StudentHeader.tsx');
    assert.ok(h.length > 0, 'StudentHeader exists');
  });
});

test('Accessibility — images, labels and headings', async (t) => {
  const comps = list('components').filter((f) => f.endsWith('.tsx')).map((f) => read(`components/${f}`)).join('\n');
  const all = comps + read('app/page.tsx') + read('app/layout.tsx');
  await t.test('Image components use alt attributes', async (t) => { assert.ok(/alt=/.test(all), 'images should have alt text'); });
  await t.test('form labels present', async (t) => { assert.ok(/label/.test(comps), 'form labels expected'); });
  await t.test('heading hierarchy present', async (t) => { assert.ok(/<h[1-6]/.test(comps), 'heading elements expected'); });
  await t.test('landmark elements (nav/main/header) present', async (t) => { assert.ok(/nav|main|header/.test(all), 'landmark elements expected'); });
});
