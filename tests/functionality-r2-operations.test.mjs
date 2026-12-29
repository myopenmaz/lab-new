import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

function read(path) {
  return readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
}

test('lib/r2.ts exports putR2Object, getR2Object, deleteR2Object, headR2Object, createR2ObjectKey', async () => {
  const r2 = read('lib/r2.ts');
  assert.ok(r2.includes('export function createR2ObjectKey'), 'createR2ObjectKey exported');
  assert.ok(r2.includes('export async function putR2Object'), 'putR2Object exported');
  assert.ok(r2.includes('export async function getR2Object'), 'getR2Object exported');
  assert.ok(r2.includes('export async function deleteR2Object'), 'deleteR2Object exported');
  assert.ok(r2.includes('export async function headR2Object'), 'headR2Object exported');
});

test('createR2ObjectKey generates resources/year/month/courseId/type/uuid.pdf keys', async () => {
  const r2 = read('lib/r2.ts');
  assert.ok(r2.includes('resources/${now.getUTCFullYear()}'), 'year segment');
  assert.ok(r2.includes("${String(now.getUTCMonth()+1).padStart(2,'0')}"), 'month segment');
  assert.ok(r2.includes('${courseId}/${type}'), 'courseId and type segments');
  assert.ok(r2.includes('${crypto.randomUUID()}.pdf'), 'UUID pdf segment');
});

test('wrangler.jsonc declares CBC_FILES R2 bucket binding', async () => {
  const wrangler = read('wrangler.jsonc');
  assert.ok(wrangler.includes('"binding": "CBC_FILES"'), 'CBC_FILES binding present');
});

test('R2 bucket name is cbc-lab-files', async () => {
  const wrangler = read('wrangler.jsonc');
  assert.ok(wrangler.includes('"bucket_name": "cbc-lab-files"'), 'bucket name is cbc-lab-files');
});

test('routes using R2: upload, multipart, replace, download', async () => {
  const upload = read('app/api/resources/upload/route.ts');
  assert.ok(upload.includes("lib/r2'"), 'upload route uses lib/r2');
  assert.ok(upload.includes('createR2ObjectKey'), 'upload route creates R2 keys');
  assert.ok(upload.includes('putR2Object'), 'upload route puts R2 objects');
  assert.ok(upload.includes('deleteR2Object'), 'upload route deletes R2 objects on error');

  const multipart = read('app/api/resources/multipart/route.ts');
  assert.ok(multipart.includes("lib/r2'"), 'multipart route uses lib/r2');
  assert.ok(multipart.includes('putR2Object'), 'multipart route puts R2 objects');
  assert.ok(multipart.includes('getR2Object'), 'multipart route gets R2 objects');
  assert.ok(multipart.includes('headR2Object'), 'multipart route heads R2 objects');
  assert.ok(multipart.includes('deleteR2Object'), 'multipart route deletes R2 objects');

  const replace = read('app/api/admin/resources/[id]/replace/route.ts');
  assert.ok(replace.includes("lib/r2'"), 'replace route uses lib/r2');
  assert.ok(replace.includes('createR2ObjectKey'), 'replace route creates R2 keys');
  assert.ok(replace.includes('putR2Object'), 'replace route puts R2 objects');
  assert.ok(replace.includes('deleteR2Object'), 'replace route deletes R2 objects');

  const download = read('app/api/resources/[id]/download/route.ts');
  assert.ok(download.includes("lib/r2'"), 'download route uses lib/r2');
  assert.ok(download.includes('getR2Object('), 'download route gets R2 objects');
});
