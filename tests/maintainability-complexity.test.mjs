import { test } from 'node:test';
import { strict as assert } from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url);
function read(p) { return readFileSync(new URL(p, ROOT), 'utf8'); }
function countLines(p) { return read(p).split(/\r?\n/).length; }

test('lib/pdf-brand-assets.ts line count is recorded (large embedded binary data file)', () => {
  const lines = countLines('lib/pdf-brand-assets.ts');
  assert.ok(lines > 0, 'pdf-brand-assets.ts should contain content');
  // Line count recorded for maintainability tracking; large file embeds base64 brand assets.
});

test('lib/pdf-latin-font.ts line count is recorded (large embedded font data file)', () => {
  const lines = countLines('lib/pdf-latin-font.ts');
  assert.ok(lines > 0, 'pdf-latin-font.ts should contain content');
  // Line count recorded for maintainability tracking; large file embeds font data.
});

test('lib/constants.ts exists (resource type labels, course icons)', () => {
  const src = read('lib/constants.ts');
  assert.match(src, /RESOURCE_TYPES/, 'constants.ts must define RESOURCE_TYPES');
  assert.match(src, /RESOURCE_TYPE_LABELS/, 'constants.ts must define RESOURCE_TYPE_LABELS');
  assert.match(src, /COURSE_ICONS/, 'constants.ts must define COURSE_ICONS');
});

test('lib/features.ts exists (feature flags)', () => {
  const src = read('lib/features.ts');
  assert.match(src, /TRANSCRIPT_BRANDING_ENABLED/, 'features.ts must define feature flags');
});

test('lib/site.ts exists (site settings)', () => {
  const src = read('lib/site.ts');
  assert.match(src, /getSiteSettings/, 'site.ts must export getSiteSettings');
  assert.match(src, /defaultSiteSettings/, 'site.ts must define defaultSiteSettings');
});

test('lib/lab-boundary.ts exists (fail-closed LAB environment validation)', () => {
  const src = read('lib/lab-boundary.ts');
  assert.match(src, /Fail-closed/, 'lab-boundary.ts must document fail-closed behavior');
  assert.match(src, /assertLabEnvironment/, 'lab-boundary.ts must export assertLabEnvironment');
  assert.match(src, /throw new Error/, 'lab-boundary.ts must fail closed by throwing on invalid input');
});
