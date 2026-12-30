import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

async function text(path){return readFile(new URL(`../${path}`,import.meta.url),'utf8')}

test('Team PDF and download routes share the Team preview authorization gate',async()=>{
 const preview=await text('app/api/team/resources/[id]/pdf/route.ts');
 const download=await text('app/api/resources/[id]/download/route.ts');
 assert.match(preview,/canPreviewTeamPdf/);
 assert.match(download,/canPreviewTeamPdf/);
 assert.match(preview,/published.*true/s);
 assert.match(preview,/archived_at.*null/s);
});

test('curriculum progress RPC never switches an existing enrollment version',async()=>{
 const db=await text('lib/db.ts');
 assert.match(db,/ON CONFLICT\(student_id\) DO NOTHING/);
 assert.match(db,/curriculum_version_conflict/);
 assert.match(db,/WHERE id = \? AND active = 1/);
});

test('student report creation is server-validated against published resources',async()=>{
 const route=await text('app/api/reports/route.ts');
 assert.match(route,/currentStudent/);
 assert.match(route,/published/);
 assert.match(route,/archived_at/);
 const schema=await text('d1/schema.sql');
 assert.match(schema,/CREATE TABLE IF NOT EXISTS resource_reports/);
});

test('Team reports remain protected by an explicit management permission',async()=>{
 const route=await text('app/api/team/reports/route.ts');
 assert.match(route,/can\(a,'moderate_comments'\)/);
});


test('Team upload/replacement routes require explicit Team management permissions',async()=>{
 const upload=await text('app/api/resources/upload/route.ts');
 const replace=await text('app/api/admin/resources/[id]/replace/route.ts');
 assert.match(upload,/can\(admin,'add_resources'\)/);
 assert.match(replace,/can\(admin,'edit_resources'\)/);
});
