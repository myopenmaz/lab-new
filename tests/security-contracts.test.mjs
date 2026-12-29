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

test('curriculum migration does not allow authenticated clients to switch curriculum versions',async()=>{
 const sql=await text('supabase/migrations/20260926083034_cbc_curriculum_2024_2025.sql');
 assert.match(sql,/GRANT SELECT,INSERT ON public\.student_curriculum_enrollments TO authenticated/);
 assert.doesNotMatch(sql,/GRANT[^;]*UPDATE[^;]*student_curriculum_enrollments/i);
 assert.doesNotMatch(sql,/CREATE POLICY enrollment_owner_update/i);
 assert.match(sql,/curriculum_versions v WHERE v\.id=version_id AND v\.active/);
});

test('student report RLS only accepts published resources in published courses',async()=>{
 const sql=await text('supabase/migrations/20260926083041_cbc_resource_reports.sql');
 assert.match(sql,/JOIN public\.courses c ON c\.id=r\.course_id/);
 assert.match(sql,/r\.published/);
 assert.match(sql,/r\.archived_at IS NULL/);
 assert.match(sql,/c\.published/);
 assert.match(sql,/c\.archived_at IS NULL/);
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
