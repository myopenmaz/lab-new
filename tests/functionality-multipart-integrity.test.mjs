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

test('app/api/resources/multipart/route.ts exists', async () => {
  assert.equal(pathExists('app/api/resources/multipart/route.ts'), true);
});

test('multipart lifecycle: init, put-part, complete, status, abort', async () => {
  const mp = read('app/api/resources/multipart/route.ts');
  assert.ok(mp.includes("action==='create'"), 'POST init action=create');
  assert.ok(mp.includes('.uploadPart('), 'PUT uploadPart (put-part)');
  assert.ok(mp.includes("action!=='complete'"), 'POST branches to complete flow');
  assert.ok(mp.includes('.complete(parts)'), 'R2 multipart complete');
  assert.ok(mp.includes('export async function GET('), 'GET status handler');
  assert.ok(mp.includes('export async function DELETE('), 'DELETE abort handler');
  assert.ok(mp.includes('.abort('), 'R2 abort');
});

test('upload session tracking table resource_upload_sessions is referenced', async () => {
  const mp = read('app/api/resources/multipart/route.ts');
  assert.ok(mp.includes("from('resource_upload_sessions')"), 'table queried');
  assert.ok(mp.includes('resource_upload_sessions'), 'table referenced');
});

test('lib/upload-policy.ts defines PART_BYTES = 8 MiB and MAX_PDF_MB = 512', async () => {
  const policy = read('lib/upload-policy.ts');
  assert.ok(policy.includes('export const PART_BYTES = 8 * 1024 * 1024;'), 'PART_BYTES = 8 MiB');
  assert.ok(policy.includes('DEFAULT_MAX_PDF_MB = 512'), 'max PDF size constant = 512 MB');
});
