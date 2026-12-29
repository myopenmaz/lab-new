import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, statSync} from 'node:fs';

function read(path) {
  return readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
}

function pathExists(path) {
  try {
    statSync(new URL(`../${path}`, import.meta.url));
    return true;
  } catch {
    return false;
  }
}

test('app/api/resources/[id]/download/route.ts exists', async () => {
  assert.equal(pathExists('app/api/resources/[id]/download/route.ts'), true);
});

test('lib/pdf-range.ts exists and exports range-related functions', async () => {
  assert.equal(pathExists('lib/pdf-range.ts'), true);
  const range = read('lib/pdf-range.ts');
  assert.ok(range.includes('RFC 9110 byte range'), 'documents RFC 9110 byte range parsing');
  assert.ok(range.includes('export function parsePdfRange'), 'exports parsePdfRange');
});

test('download route reads R2 object body (getR2Object / object.body)', async () => {
  const download = read('app/api/resources/[id]/download/route.ts');
  assert.ok(download.includes('getR2Object('), 'download route calls getR2Object');
  assert.ok(download.includes('object.body'), 'download route streams object.body');
});

test('download route does NOT parse Range or handle 206 (known gap)', async () => {
  const download = read('app/api/resources/[id]/download/route.ts');
  assert.ok(!download.toLowerCase().includes('range'), 'no Range header parsing');
  assert.ok(!download.includes('206'), 'no 206 Partial Content status handling');
});
