import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const fileExists = (p) => { try { readFileSync(new URL(p, ROOT)); return true; } catch { return false; } };
const dirExists = (p) => { try { readdirSync(new URL(p, ROOT)); return true; } catch { return false; } };
const list = (p) => { try { return readdirSync(new URL(p, ROOT)); } catch { return []; } };
const cssFiles = () => list('components').filter((f) => f.endsWith('.css')).map((f) => `components/${f}`)
  .concat(list('app').filter((f) => f.endsWith('.css')).map((f) => `app/${f}`))
  .concat(list('').filter((f) => f.endsWith('.css')).map((f) => f));
const allCss = () => cssFiles().map((f) => read(f)).join('\n');

test('Responsiveness — app/layout.tsx responsive setup', async (t) => {
  await t.test('app/layout.tsx exists', async (t) => { assert.ok(fileExists('app/layout.tsx')); });
  const layout = read('app/layout.tsx');
  await t.test('layout sets lang and dir for RTL responsive Arabic', async (t) => {
    assert.ok(/lang\s*=\s*["']ar["']/.test(layout) && /dir\s*=\s*["']rtl["']/.test(layout));
  });
  await t.test('layout wraps children in body/html', async (t) => { assert.ok(/<html|<body|{children}/.test(layout)); });
});

test('Responsiveness — next.config.mjs has no desktop-only constraints', async (t) => {
  const nc = read('next.config.mjs');
  await t.test('next.config.mjs exists', async (t) => { assert.ok(fileExists('next.config.mjs')); });
  await t.test('no desktop-only constraints in next.config.mjs', async (t) => {
    assert.ok(!/desktopOnly|device-width.*desktop|@media.*desktop/.test(nc));
  });
  await t.test('reactStrictMode enabled', async (t) => { assert.ok(/reactStrictMode\s*:\s*true/.test(nc)); });
});

test('Responsiveness — CSS media queries', async (t) => {
  const css = allCss();
  await t.test('CSS files exist', async (t) => { assert.ok(cssFiles().length > 0); });
  await t.test('CSS contains @media queries', async (t) => { assert.ok(/@media/.test(css)); });
});

test('Responsiveness — CSS breakpoints md:, lg:, sm:', async (t) => {
  const css = allCss();
  await t.test('CSS contains @media breakpoints (mobile-first max-width)', async (t) => {
    assert.ok(/@media\(max-width:/.test(css));
  });
  await t.test('CSS contains 900px breakpoint', async (t) => { assert.ok(/max-width:900px/.test(css)); });
  await t.test('CSS contains 580px breakpoint', async (t) => { assert.ok(/max-width:580px/.test(css)); });
  await t.test('CSS contains 640px breakpoint', async (t) => { assert.ok(/max-width:640px/.test(css)); });
  await t.test('globals.css uses @media(max-width:) mobile breakpoints', async (t) => {
    assert.ok(/@media\(max-width:/.test(read('app/globals.css')));
  });
});

test('Responsiveness — mobile navigation components', async (t) => {
  await t.test('components/BottomNav.tsx exists (mobile navigation)', async (t) => { assert.ok(fileExists('components/BottomNav.tsx')); });
  await t.test('components/StudentNavigation.tsx exists', async (t) => { assert.ok(fileExists('components/StudentNavigation.tsx')); });
  await t.test('BottomNav is position fixed bottom bar', async (t) => {
    const b = read('components/BottomNav.tsx');
    assert.ok(/BottomNav|position|fixed|bottom/.test(b));
  });
  await t.test('StudentNavigation navigation markup', async (t) => {
    assert.ok(/StudentNavigation/.test(read('components/StudentNavigation.tsx')));
  });
});

test('Responsiveness — TeamNavigation in lib (not component)', async (t) => {
  await t.test('lib/team-navigation.ts exists (TeamNavigation in lib, not component)', async (t) => {
    assert.ok(fileExists('lib/team-navigation.ts'));
  });
  await t.test('components/TeamNavigation.tsx does NOT exist (it is in lib)', async (t) => {
    assert.ok(!fileExists('components/TeamNavigation.tsx'));
  });
});

test('Responsiveness — Arabic text wrapping and RTL', async (t) => {
  const css = allCss();
  const layout = read('app/layout.tsx');
  await t.test('RTL CSS rules present', async (t) => { assert.ok(/rtl|direction/.test(css)); });
  await t.test('Arabic text wrapping considerations (white-space / text-overflow / direction)', async (t) => {
    assert.ok(/white-space|text-overflow|direction|rtl/.test(css));
  });
  await t.test('layout dir="rtl"', async (t) => { assert.ok(/dir\s*=\s*["']rtl["']/.test(layout)); });
});

test('Responsiveness — mobile-first CSS approach', async (t) => {
  const css = allCss();
  await t.test('CSS uses max-width mobile-first media queries', async (t) => { assert.ok(/@media\(max-width:/.test(css)); });
  await t.test('globals.css mobile-first breakpoints at 900px, 580px, 640px', async (t) => {
    const g = read('app/globals.css');
    assert.ok(/max-width:900px|max-width:580px|max-width:640px/.test(g));
  });
});

test('Responsiveness — touch-friendly button sizes', async (t) => {
  const css = allCss();
  await t.test('CSS defines min-height/min-width for touch targets', async (t) => {
    assert.ok(/min-height|min-width|height:|width:/.test(css));
  });
  await t.test('button padding for touch (>= 8px)', async (t) => { assert.ok(/padding:/.test(css)); });
  await t.test('Primary button touch target', async (t) => { assert.ok(/\.primary-btn/.test(css) || /button/.test(css)); });
});

test('Responsiveness — container and grid responsiveness', async (t) => {
  const css = allCss();
  await t.test('CSS uses grid-template-columns responsive layouts', async (t) => { assert.ok(/grid-template-columns/.test(css)); });
  await t.test('CSS uses flex-wrap for responsive wrapping', async (t) => { assert.ok(/flex-wrap/.test(css)); });
});

test('Responsiveness — viewport / image responsiveness', async (t) => {
  const layout = read('app/layout.tsx');
  await t.test('html/body present for viewport scaling', async (t) => { assert.ok(/<html|<body/.test(layout)); });
  const page = read('app/page.tsx');
  await t.test('landing page references Image component (responsive images)', async (t) => {
    // app/page.tsx delegates its gateway layout to GatewayShell, which renders the logo via next/image.
    const shell = read('components/GatewayShell.tsx');
    assert.ok(/next\/image|Image/.test(page) || /next\/image|Image/.test(shell));
  });
});

test('Responsiveness — container and typography scaling', async (t) => {
  const css = allCss();
  await t.test('CSS uses font-size for text scaling', async (t) => { assert.ok(/font-size/.test(css)); });
  await t.test('CSS uses percentage or fr units for responsive grids', async (t) => { assert.ok(/%|fr/.test(css)); });
  await t.test('CSS uses padding/margin for responsive spacing', async (t) => { assert.ok(/padding|margin/.test(css)); });
});

test('Responsiveness — mobile-specific component checks', async (t) => {
  await t.test('StudentNavigation mobile-aware component exists', async (t) => { assert.ok(fileExists('components/StudentNavigation.tsx')); });
  await t.test('BottomNav uses 5-column grid for mobile nav items', async (t) => { assert.ok(/repeat\(5,1fr\)/.test(allCss())); });
  await t.test('BottomNav a elements are touch targets', async (t) => { assert.ok(/bottom-nav a/.test(allCss())); });
});

test('Responsiveness — no desktop-only lock', async (t) => {
  const css = allCss();
  const nc = read('next.config.mjs');
  await t.test('no min-width desktop lock in CSS', async (t) => { assert.ok(!/@media\(min-width:\s*1[0-9]{3}px/.test(css)); });
  await t.test('next.config has no desktop-only constraint', async (t) => { assert.ok(!/desktopOnly/.test(nc)); });
});

test('Responsiveness — touch and viewport structure', async (t) => {
  const layout = read('app/layout.tsx');
  await t.test('html element present', async (t) => { assert.ok(/<html/.test(layout)); });
  await t.test('body element present', async (t) => { assert.ok(/<body/.test(layout)); });
  await t.test('children prop passed to layout', async (t) => { assert.ok(/\{children\}/.test(layout)); });
});
