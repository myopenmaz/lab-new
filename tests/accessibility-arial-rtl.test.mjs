import { test } from 'node:test';
import { strict as assert } from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url);
function read(p) { return readFileSync(new URL(p, ROOT), 'utf8'); }
function exists(p) {
  try { readFileSync(new URL(p, ROOT)); return true; } catch { return false; }
}

test('app/layout.tsx sets lang="ar" (Arabic language)', () => {
  const src = read('app/layout.tsx');
  assert.match(src, /lang\s*=\s*["']ar["']/, 'layout.tsx must set lang="ar"');
});

test('app/layout.tsx sets dir="rtl" (right-to-left direction)', () => {
  const src = read('app/layout.tsx');
  assert.match(src, /dir\s*=\s*["']rtl["']/, 'layout.tsx must set dir="rtl"');
});

test('components/ProtectedPdfViewer.tsx exists (PDF viewer component)', () => {
  assert.ok(exists('components/ProtectedPdfViewer.tsx'), 'components/ProtectedPdfViewer.tsx must exist');
});

test('components/TeamPdfViewer.tsx exists (PDF viewer component)', () => {
  assert.ok(exists('components/TeamPdfViewer.tsx'), 'components/TeamPdfViewer.tsx must exist');
});

test('components/StudentPdfPreview.tsx exists (PDF preview component)', () => {
  assert.ok(exists('components/StudentPdfPreview.tsx'), 'components/StudentPdfPreview.tsx must exist');
});

test('app/globals.css exists (CSS for styling)', () => {
  assert.ok(exists('app/globals.css'), 'app/globals.css must exist');
});

test('RTL-related CSS (rtl or direction) exists in CSS files', () => {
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
  let rtlFound = false;
  let matchedFile = '';
  for (const f of cssFiles) {
    const css = read(f);
    if (/rtl|direction/i.test(css)) { rtlFound = true; matchedFile = f; break; }
  }
  assert.ok(rtlFound, `expected at least one CSS file under ${cssRoots.join(', ')} to contain rtl or direction (checked ${cssFiles.length} files); matched: ${matchedFile}`);
});
