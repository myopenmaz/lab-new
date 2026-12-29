import { test } from 'node:test';
import { strict as assert } from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url);
function read(p) { return readFileSync(new URL(p, ROOT), 'utf8'); }
function exists(p) {
  try { readFileSync(new URL(p, ROOT)); return true; } catch { return false; }
}

test('app/layout.tsx includes viewport meta tag or responsive setup', () => {
  const src = read('app/layout.tsx');
  const hasViewport = /name\s*=\s*["']viewport["']|width=device-width/.test(src);
  const hasResponsiveSetup = /lang\s*=\s*["']ar["']|dir\s*=\s*["']rtl["']/.test(src);
  assert.ok(hasViewport || hasResponsiveSetup, 'layout.tsx must include a viewport meta tag or responsive/international setup (lang/dir)');
});

test('next.config.mjs has no desktop-only constraints', () => {
  const cfg = read('next.config.mjs');
  assert.ok(!/desktop-only|mobileOnly|onlyDesktop/i.test(cfg), 'next.config.mjs must not impose desktop-only constraints');
  assert.match(cfg, /headers/, 'next.config.mjs must configure headers (responsive-friendly, not desktop-locked)');
});

test('CSS files contain responsive breakpoints (@media, md:, lg:, sm:)', () => {
  const cssRoots = ['app/', 'components/'];
  const cssFiles = [];
  function collect(dir) {
    for (const entry of readdirSync(new URL(dir, ROOT), { withFileTypes: true })) {
      const full = dir.endsWith('/') ? dir + entry.name : dir + '/' + entry.name;
      if (entry.isDirectory()) collect(full + '/');
      else if (entry.name.endsWith('.css')) cssFiles.push(full);
    }
  }
  for (const root of cssRoots) collect(root);
  const breakpoint = /@media|md:|lg:|sm:|xl:/;
  let breakpointFound = 0;
  for (const f of cssFiles) {
    if (breakpoint.test(read(f))) breakpointFound += 1;
  }
  assert.ok(breakpointFound > 0, `expected at least one CSS file to define responsive breakpoints; checked ${cssFiles.length} CSS files`);
});

test('touch-friendly navigation components exist (BottomNav)', () => {
  assert.ok(exists('components/BottomNav.tsx'), 'components/BottomNav.tsx must exist (touch-friendly bottom navigation)');
});

test('navigation components exist for touch-friendly navigation', () => {
  const navCandidates = ['components/StudentNavigation.tsx', 'components/StudentHeader.tsx', 'components/TeamWorkspaceShell.tsx'];
  let found = 0;
  for (const c of navCandidates) if (exists(c)) found += 1;
  assert.ok(found > 0, `expected at least one navigation component; checked ${navCandidates.join(', ')}`);
});
