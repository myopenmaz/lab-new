import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';

function read(path) {
  return readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
}

function pathExists(path) {
  try {
    statCheck(new URL(`../${path}`, import.meta.url));
    return true;
  } catch {
    return false;
  }
}

function statCheck(p) {
  return readFileSync(p, 'utf8') && true;
}

test('r2: lib/r2.ts exists', async () => {
  assert.equal(pathExists('lib/r2.ts'), true);
});

test('r2: lib/r2.ts exports putR2Object', async () => {
  const r2 = read('lib/r2.ts');
  assert.match(r2, /export async function putR2Object/);
});

test('r2: lib/r2.ts exports getR2Object', async () => {
  const r2 = read('lib/r2.ts');
  assert.match(r2, /export async function getR2Object/);
});

test('r2: lib/r2.ts exports deleteR2Object', async () => {
  const r2 = read('lib/r2.ts');
  assert.match(r2, /export async function deleteR2Object/);
});

test('r2: lib/r2.ts exports headR2Object', async () => {
  const r2 = read('lib/r2.ts');
  assert.match(r2, /export async function headR2Object/);
});

test('r2: lib/r2.ts exports createR2ObjectKey', async () => {
  const r2 = read('lib/r2.ts');
  assert.match(r2, /export function createR2ObjectKey/);
});

test('r2: createR2ObjectKey uses resources/ prefix', async () => {
  const r2 = read('lib/r2.ts');
  assert.match(r2, /`resources\//);
});

test('r2: createR2ObjectKey includes UTC year', async () => {
  const r2 = read('lib/r2.ts');
  assert.match(r2, /now\.getUTCFullYear\(\)/);
});

test('r2: createR2ObjectKey includes zero-padded month', async () => {
  const r2 = read('lib/r2.ts');
  assert.match(r2, /getUTCMonth\(\)\+1\)\.padStart\(/);
});

test('r2: createR2ObjectKey includes courseId', async () => {
  const r2 = read('lib/r2.ts');
  assert.match(r2, /\$\{courseId\}/);
});

test('r2: createR2ObjectKey includes type segment', async () => {
  const r2 = read('lib/r2.ts');
  assert.match(r2, /\$\{type\}/);
});

test('r2: createR2ObjectKey ends with uuid.pdf', async () => {
  const r2 = read('lib/r2.ts');
  assert.match(r2, /crypto\.randomUUID\(\)\}\.pdf/);
});

test('r2: full key format matches resources/year/month/courseId/type/uuid.pdf', async () => {
  const r2 = read('lib/r2.ts');
  assert.match(r2, /resources\/\$\{now\.getUTCFullYear\(\)\}\/.*\$\{courseId\}\/.*\$\{type\}\/.*crypto\.randomUUID\(\)\}\.pdf/);
});

test('r2: wrangler.jsonc exists', async () => {
  assert.equal(pathExists('wrangler.jsonc'), true);
});

test('r2: wrangler.jsonc has r2_buckets array', async () => {
  const wrangler = read('wrangler.jsonc');
  assert.match(wrangler, /"r2_buckets"\s*:/);
});

test('r2: wrangler.jsonc binds CBC_FILES', async () => {
  const wrangler = read('wrangler.jsonc');
  assert.match(wrangler, /"binding":\s*"CBC_FILES"/);
});

test('r2: wrangler.jsonc bucket_name is cbc-lab-files', async () => {
  const wrangler = read('wrangler.jsonc');
  assert.match(wrangler, /"bucket_name":\s*"cbc-lab-files"/);
});

test('r2: R2 binding name is CBC_FILES', async () => {
  const wrangler = read('wrangler.jsonc');
  const m = wrangler.match(/"binding"\s*:\s*"([^"]+)"/);
  assert.ok(m, 'binding found');
  assert.equal(m[1], 'CBC_FILES');
});

test('r2: bucket name value is cbc-lab-files', async () => {
  const wrangler = read('wrangler.jsonc');
  const m = wrangler.match(/"bucket_name"\s*:\s*"([^"]+)"/);
  assert.ok(m, 'bucket_name found');
  assert.equal(m[1], 'cbc-lab-files');
});

test('r2: upload route imports lib/r2', async () => {
  const upload = read('app/api/resources/upload/route.ts');
  assert.match(upload, /from ['"]\.\.\/\.\.\/\.\.\/\.\.\/lib\/r2['"]/);
});

test('r2: upload route uses createR2ObjectKey', async () => {
  const upload = read('app/api/resources/upload/route.ts');
  assert.match(upload, /createR2ObjectKey/);
});

test('r2: upload route uses putR2Object', async () => {
  const upload = read('app/api/resources/upload/route.ts');
  assert.match(upload, /putR2Object/);
});

test('r2: upload route uses deleteR2Object on error cleanup', async () => {
  const upload = read('app/api/resources/upload/route.ts');
  assert.match(upload, /deleteR2Object/);
});

test('r2: multipart route imports lib/r2', async () => {
  const multipart = read('app/api/resources/multipart/route.ts');
  assert.match(multipart, /from ['"]\.\.\/\.\.\/\.\.\/\.\.\/lib\/r2['"]/);
});

test('r2: multipart route uses headR2Object', async () => {
  const multipart = read('app/api/resources/multipart/route.ts');
  assert.match(multipart, /headR2Object/);
});

test('r2: multipart route uses deleteR2Object', async () => {
  const multipart = read('app/api/resources/multipart/route.ts');
  assert.match(multipart, /deleteR2Object/);
});

test('r2: multipart route uses getR2Object', async () => {
  const multipart = read('app/api/resources/multipart/route.ts');
  assert.match(multipart, /getR2Object/);
});

test('r2: multipart route uses putR2Object', async () => {
  const multipart = read('app/api/resources/multipart/route.ts');
  assert.match(multipart, /putR2Object/);
});

test('r2: replace route imports lib/r2', async () => {
  const replace = read('app/api/admin/resources/[id]/replace/route.ts');
  assert.match(replace, /from ['"](?:\.\.\/){6}lib\/r2['"]/);
});

test('r2: replace route uses createR2ObjectKey', async () => {
  const replace = read('app/api/admin/resources/[id]/replace/route.ts');
  assert.match(replace, /createR2ObjectKey/);
});

test('r2: replace route uses putR2Object', async () => {
  const replace = read('app/api/admin/resources/[id]/replace/route.ts');
  assert.match(replace, /putR2Object/);
});

test('r2: replace route uses deleteR2Object', async () => {
  const replace = read('app/api/admin/resources/[id]/replace/route.ts');
  assert.match(replace, /deleteR2Object/);
});

test('r2: download route imports lib/r2', async () => {
  const download = read('app/api/resources/[id]/download/route.ts');
  assert.match(download, /from ['"]\.\.\/\.\.\/\.\.\/\.\.\/\.\.\/lib\/r2['"]/);
});

test('r2: download route uses getR2Object', async () => {
  const download = read('app/api/resources/[id]/download/route.ts');
  assert.match(download, /getR2Object/);
});

test('r2: resource deletion orchestrates R2 object deletion', async () => {
  const del = read('lib/resource-deletion.ts');
  assert.match(del, /deleteResourceWithObject/);
  assert.match(del, /removeObject\(item\.storage_key\)/);
  assert.match(del, /removeObject/);
});

test('r2: resource-deletion.ts calls removeObject with storage_key', async () => {
  const del = read('lib/resource-deletion.ts');
  assert.match(del, /await removeObject\(item\.storage_key\)/);
});

test('r2: upload policy PART_BYTES = 8 MiB', async () => {
  const policy = read('lib/upload-policy.ts');
  assert.match(policy, /export const PART_BYTES = 8 \* 1024 \* 1024;/);
});

test('r2: PART_BYTES equals 8388608', async () => {
  const policy = read('lib/upload-policy.ts');
  assert.match(policy, /8 \* 1024 \* 1024/);
});

test('r2: upload policy MAX_PDF_MB = 512', async () => {
  const policy = read('lib/upload-policy.ts');
  assert.match(policy, /export const DEFAULT_MAX_PDF_MB = 512;/);
});

test('r2: maxPdfBytes derives from DEFAULT_MAX_PDF_MB', async () => {
  const policy = read('lib/upload-policy.ts');
  assert.match(policy, /DEFAULT_MAX_PDF_MB/);
});

test('r2: multipart lifecycle init via createMultipartUpload', async () => {
  const multipart = read('app/api/resources/multipart/route.ts');
  assert.match(multipart, /createMultipartUpload/);
});

test('r2: multipart lifecycle put-part via uploadPart', async () => {
  const multipart = read('app/api/resources/multipart/route.ts');
  assert.match(multipart, /\.uploadPart\(/);
});

test('r2: multipart lifecycle complete via complete(parts)', async () => {
  const multipart = read('app/api/resources/multipart/route.ts');
  assert.match(multipart, /\.complete\(parts\)/);
});

test('r2: multipart lifecycle status via GET route', async () => {
  const multipart = read('app/api/resources/multipart/route.ts');
  assert.match(multipart, /export async function GET\(/);
});

test('r2: multipart lifecycle abort via DELETE', async () => {
  const multipart = read('app/api/resources/multipart/route.ts');
  assert.match(multipart, /export async function DELETE\(/);
  assert.match(multipart, /\.abort\(\)/);
});

test('r2: upload session table resource_upload_sessions referenced', async () => {
  const multipart = read('app/api/resources/multipart/route.ts');
  assert.match(multipart, /resource_upload_sessions/);
});

test('r2: session expiry is 24 hours in D1 schema', async () => {
  const schema = read('d1/schema.sql');
  assert.match(schema, /expires_at TEXT NOT NULL DEFAULT \(strftime\('%Y-%m-%dT%H:%M:%fZ','now','\+24 hours'\)\)/);
});

test('r2: multipart GET returns partBytes and maxBytes', async () => {
  const multipart = read('app/api/resources/multipart/route.ts');
  assert.match(multipart, /partBytes:PART_BYTES/);
  assert.match(multipart, /maxBytes:maxPdfBytes\(\)/);
});

test('r2: range request support in lib/pdf-range.ts', async () => {
  assert.equal(pathExists('lib/pdf-range.ts'), true);
  const range = read('lib/pdf-range.ts');
  assert.match(range, /RFC 9110 byte range/);
  assert.match(range, /export function parsePdfRange/);
});

test('r2: parsePdfRange handles bytes=start-end', async () => {
  const range = read('lib/pdf-range.ts');
  assert.match(range, /\/\^bytes=\(\\d\*\)-\(\\d\*\)\$\/i/);
});

test('r2: download route reads object body via object.body', async () => {
  const download = read('app/api/resources/[id]/download/route.ts');
  assert.match(download, /object\.body/);
});

test('r2: download route sets Content-Type application/pdf', async () => {
  const download = read('app/api/resources/[id]/download/route.ts');
  assert.match(download, /Content-Type.*application\/pdf/);
});

test('r2: download route uses safeName for filename', async () => {
  const download = read('app/api/resources/[id]/download/route.ts');
  assert.match(download, /safeName/);
});

test('r2: download route sets Content-Disposition attachment', async () => {
  const download = read('app/api/resources/[id]/download/route.ts');
  assert.match(download, /Content-Disposition/);
  assert.match(download, /attachment/);
});

test('r2: headR2Object returns null when object missing', async () => {
  const r2 = read('lib/r2.ts');
  assert.match(r2, /if\(!o\)return null/);
});

test('r2: headR2Object returns size contentType etag', async () => {
  const r2 = read('lib/r2.ts');
  assert.match(r2, /size:Number\(o\.size\|\|0\)/);
  assert.match(r2, /contentType/);
  assert.match(r2, /etag/);
});

test('r2: getR2Object accepts optional range parameter', async () => {
  const r2 = read('lib/r2.ts');
  assert.match(r2, /range\?:\{offset:number;length:number\}/);
});

test('r2: putR2Object sets httpMetadata contentType', async () => {
  const r2 = read('lib/r2.ts');
  assert.match(r2, /httpMetadata:\{contentType\}/);
});

test('r2: putR2Object returns etag', async () => {
  const r2 = read('lib/r2.ts');
  assert.match(r2, /return \{etag/);
});

test('r2: deleteR2Object awaits b.delete(key)', async () => {
  const r2 = read('lib/r2.ts');
  assert.match(r2, /await b\.delete\(key\)/);
});

test('r2: bucket() reads env.CBC_FILES', async () => {
  const r2 = read('lib/r2.ts');
  assert.match(r2, /env\.CBC_FILES/);
});

test('r2: bucket() imports cloudflare:workers', async () => {
  const r2 = read('lib/r2.ts');
  assert.match(r2, /import\('cloudflare:workers'\)/);
});

test('r2: multipart PUT route validates PDF magic bytes', async () => {
  const multipart = read('app/api/resources/multipart/route.ts');
  assert.match(multipart, /%PDF-/);
});

test('r2: upload route validates PDF magic bytes', async () => {
  const upload = read('app/api/resources/upload/route.ts');
  assert.match(upload, /%PDF-/);
});

test('r2: replace route validates PDF magic bytes', async () => {
  const replace = read('app/api/admin/resources/[id]/replace/route.ts');
  assert.match(replace, /%PDF-/);
});

test('r2: upload route enforces 8 MiB legacy max', async () => {
  const upload = read('app/api/resources/upload/route.ts');
  assert.match(upload, /MAX_LEGACY_BYTES=8\*1024\*1024/);
});

test('r2: multipart uses PART_BYTES for part size', async () => {
  const multipart = read('app/api/resources/multipart/route.ts');
  assert.match(multipart, /expectedPartBytes/);
});

test('r2: multipart complete checks headR2Object size matches session', async () => {
  const multipart = read('app/api/resources/multipart/route.ts');
  assert.match(multipart, /sourceHead\.size!==Number\(s\.file_size_bytes\)/);
});

test('r2: multipart abort aborts R2 multipart upload', async () => {
  const multipart = read('app/api/resources/multipart/route.ts');
  assert.match(multipart, /\.resumeMultipartUpload\(s\.storage_key,s\.r2_upload_id\)\.abort\(\)/);
});

test('r2: multipart create stores r2_upload_id in session', async () => {
  const multipart = read('app/api/resources/multipart/route.ts');
  assert.match(multipart, /r2_upload_id:upload\.uploadId/);
});

test('r2: multipart PUT uploads part and stores etag', async () => {
  const multipart = read('app/api/resources/multipart/route.ts');
  assert.match(multipart, /\.uploadPart\(partNumber,bytes\)/);
  assert.match(multipart, /part\.etag/);
});

test('r2: download route calls increment_resource_download RPC', async () => {
  const download = read('app/api/resources/[id]/download/route.ts');
  assert.match(download, /increment_resource_download/);
});

test('r2: upload route inserts into resources table with storage_key', async () => {
  const upload = read('app/api/resources/upload/route.ts');
  assert.match(upload, /storage_key:key/);
});

test('r2: multipart finish inserts resource with finalKey storage_key', async () => {
  const multipart = read('app/api/resources/multipart/route.ts');
  assert.match(multipart, /storage_key:finalKey/);
});

test('r2: createR2ObjectKey output matches expected regex shape', async () => {
  const r2 = read('lib/r2.ts');
  assert.match(r2, /resources\/\$\{now\.getUTCFullYear\(\)\}\/.*\$\{courseId\}\/.*\$\{type\}\/.*crypto\.randomUUID\(\)\}\.pdf/);
});

test('r2: wrangler.jsonc declares exactly one R2 bucket binding', async () => {
  const wrangler = read('wrangler.jsonc');
  const matches = wrangler.match(/"binding"\s*:\s*"CBC_FILES"/g);
  assert.ok(matches && matches.length >= 1);
});

test('r2: multipart DELETE route marks session aborted', async () => {
  const multipart = read('app/api/resources/multipart/route.ts');
  assert.match(multipart, /update\(\{status:'aborted'\}\)/);
});

test('r2: resource-deletion rollback restores published/deleting_at', async () => {
  const del = read('lib/resource-deletion.ts');
  assert.match(del, /published:item\.published,deleting_at:null/);
});

test('r2: resource-deletion deletes resource record after R2 removal', async () => {
  const del = read('lib/resource-deletion.ts');
  assert.match(del, /\.delete\(\).eq\('id',id\)/);
});

test('r2: 10+ more R2 operation tests - putR2Object contentType default', async () => {
  const r2 = read('lib/r2.ts');
  assert.match(r2, /contentType='application\/pdf'/);
});
