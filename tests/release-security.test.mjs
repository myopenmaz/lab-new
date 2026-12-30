import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';

async function source(path){return readFile(new URL(`../${path}`,import.meta.url),'utf8')}

test('every Team content deletion enforces role and the same confirmation code on the server',async()=>{
 const routes=[
  'app/api/admin/resources/[id]/route.ts',
  'app/api/admin/resources/bulk/route.ts',
  'app/api/admin/courses/route.ts',
  'app/api/admin/topics/route.ts',
  'app/api/admin/videos/[id]/route.ts',
  'app/api/admin/training/route.ts',
  'app/api/admin/users/route.ts'
 ];
 const shared=await source('lib/delete-confirmation.ts');
 assert.match(shared,/DELETE_CONFIRMATION_CODE='6916'/);
 for(const path of routes){
  const text=await source(path);
  const handler=text.slice(Math.max(text.indexOf('export async function DELETE'),text.indexOf("if(action==='delete')")));
  assert.match(handler,/validDeleteCode\(.*confirm\)/,path);
  assert.match(handler,/can\(.*'(?:delete_resources|manage_courses|manage_topics|delete_videos|manage_training|manage_users)'\)/,path);
  assert.doesNotMatch(handler,/action==='hard_delete'|archived:true|Archive before permanent deletion/,path);
 }
 const users=await source('app/api/admin/users/route.ts');
 assert.match(users,/target\.role==='primary_admin'.*403/s);
});

test('report and search tables are server-only D1 tables accessed by authenticated routes',async()=>{
 const schema=await source('d1/schema.sql');
 assert.match(schema,/CREATE TABLE IF NOT EXISTS resource_reports/);
 assert.match(schema,/CREATE TABLE IF NOT EXISTS search_events/);
 const reports=await source('app/api/reports/route.ts');
 assert.match(reports,/currentStudent\(\)/);
 assert.match(reports,/\.insert\(\{[\s\S]*?\}\)\.select\('id'\)\.single\(\)/);
 assert.doesNotMatch(reports,/supabase/i);
});

test('R2 deletion failure leaves its database row and restores publication; success removes R2 first',async()=>{
 const {deleteResourceWithObject}=await import('../lib/resource-deletion.ts');
 function database(failDelete=false){
  const calls=[];
  const row={id:'resource-1',storage_key:'resources/test.pdf',published:true,deleting_at:null};
  return {calls,row,client:{from(table){
   assert.equal(table,'resources');
   let operation='read';
   const query={
    select(){return query},eq(){return query},is(){return query},not(){return query},
    update(values){operation=values.deleting_at===null?'restore':'reserve';query.values=values;return query},
    delete(){operation='delete';return query},
    async maybeSingle(){
     calls.push(operation);
     if(operation==='read')return {data:{...row},error:null};
     if(operation==='reserve'){Object.assign(row,query.values);return {data:{id:row.id},error:null}}
     if(operation==='restore'){Object.assign(row,query.values);return {data:{id:row.id},error:null}}
     if(failDelete)return {data:null,error:{code:'23503',message:'Related record'}};
     return {data:{id:row.id},error:null};
    },
    then(resolve){
     calls.push(operation);
     Object.assign(row,query.values);
     return Promise.resolve({data:{id:row.id},error:null}).then(resolve);
    }
   };
   return query;
  }}};
 }
 const failed=database();
 const oldError=console.error;console.error=()=>{};
 try{
  const failure=await deleteResourceWithObject(failed.client,'resource-1',async()=>{failed.calls.push('R2');throw Error('R2 unavailable')});
  assert.equal(failure.status,503);
  assert.deepEqual(failed.calls,['read','reserve','R2','restore']);
  assert.equal(failed.row.published,true);
  assert.equal(failed.row.deleting_at,null);
  failed.calls.length=0;
  assert.deepEqual(await deleteResourceWithObject(failed.client,'resource-1',async()=>{failed.calls.push('R2')}),{ok:true});
  assert.deepEqual(failed.calls,['read','reserve','R2','delete']);
  const success=database();
  assert.deepEqual(await deleteResourceWithObject(success.client,'resource-1',async()=>{success.calls.push('R2')}),{ok:true});
  assert.deepEqual(success.calls,['read','reserve','R2','delete']);
  const dbFailure=database(true);
  const retry=await deleteResourceWithObject(dbFailure.client,'resource-1',async()=>{dbFailure.calls.push('R2')});
  assert.equal(retry.status,409);
  assert.equal(dbFailure.row.published,false);
  assert.ok(dbFailure.row.deleting_at);
 }finally{console.error=oldError}
});

test('course deletion cannot cascade R2 files, and D1 schema covers required tables',async()=>{
 const sql=await source('d1/schema.sql');
 assert.match(sql,/deleting_at TEXT/);
 assert.match(sql,/course_id TEXT NOT NULL REFERENCES courses\(id\) ON DELETE RESTRICT/);
 const courses=await source('app/api/admin/courses/route.ts');
 assert.match(courses,/if\(count\)return NextResponse\.json/);
 assert.match(courses,/\.in\('status',\['pending','finalizing'\]\)/);
 assert.match(courses,/if\(activeUploads\)return NextResponse\.json/);
 assert.match(courses,/\.in\('status',\['completed','aborted'\]\)/);
 assert.doesNotMatch(courses,/deleteR2Object/);
 for(const table of ['curriculum_versions','curriculum_courses','course_relationships','search_events','resource_reports','resource_upload_sessions']){
  assert.match(sql,new RegExp(`CREATE TABLE IF NOT EXISTS ${table}`),table);
 }
 const search=await source('lib/search.ts');
 assert.match(search,/getSearchSuggestions/);
 const db=await source('lib/db.ts');
 assert.match(db,/cbc_search_suggestions/);
});


test('shared private PDF.js viewer uses a same-origin worker and role-specific ranged endpoints',async()=>{
 const pkg=JSON.parse(await source('package.json'));
 assert.equal(pkg.dependencies['react-server-dom-webpack'],'19.3.1');
 assert.equal(pkg.dependencies['@embedpdf/react-pdf-viewer'],undefined);
 assert.ok(pkg.dependencies['pdfjs-dist']);
 assert.equal(pkg.dependencies.react,'19.3.1');
 assert.equal(pkg.dependencies['react-dom'],'19.3.1');
 assert.equal(pkg.dependencies['@supabase/supabase-js'],undefined);
 assert.equal(pkg.dependencies['@supabase/ssr'],undefined);

 const viewer=await source('components/ProtectedPdfViewer.tsx');
 assert.match(viewer,/import\('pdfjs-dist'\)/);
 assert.match(viewer,/pdf\.worker\.min\.mjs/);
 assert.match(viewer,/url:sourceUrl/);
 assert.match(viewer,/withCredentials:true/);
 assert.match(viewer,/rangeChunkSize:524288/);
 assert.match(viewer,/render\.promise/);
 assert.match(viewer,/render\?\.cancel\(\)/);
 assert.match(viewer,/task\?\.destroy\(\)/);
 const teamWrapper=await source('components/TeamPdfViewer.tsx');
 const studentWrapper=await source('components/StudentPdfPreview.tsx');
 assert.match(teamWrapper,/\/api\/team\/resources\/.*\/pdf/);
 assert.match(studentWrapper,/\/api\/student\/resources\/.*\/pdf/);
 assert.match(studentWrapper,/setOpened\(true\)/);

 const myLibrary=await source('app/my-library/page.tsx');
 assert.doesNotMatch(myLibrary,/CourseNavigator|خارطة المساقات|tab==='navigator'/);

 const pdfRoute=await source('app/api/team/resources/[id]/pdf/route.ts');
 assert.match(pdfRoute,/Content-Length/);
 assert.match(pdfRoute,/canPreviewTeamPdf\(admin\)/);
 assert.match(pdfRoute,/Content-Range/);
 assert.match(pdfRoute,/getR2Object\(r\.storage_key,bytes/);
 const studentRoute=await source('app/api/student/resources/[id]/pdf/route.ts');
 assert.match(studentRoute,/await currentStudent\(\)/);
 assert.match(studentRoute,/if\(!student\).*401/);
 assert.match(studentRoute,/\.eq\('published',true\)\.is\('archived_at',null\)/);
 assert.match(studentRoute,/\.eq\('courses\.published',true\)\.is\('courses\.archived_at',null\)/);
 assert.match(studentRoute,/Content-Range/);
 assert.doesNotMatch(studentRoute,/currentAdmin|canPreviewTeamPdf/);

 // CBC Lab intentionally has no production deployment workflow.
 const {access}=await import('node:fs/promises');
 await assert.rejects(access(new URL('../.github/workflows/deploy-cloudflare.yml',import.meta.url)));
 const labPreflight=await source('scripts/lab-preflight.mjs');
 assert.match(labPreflight,/CBC_ENV/);
 assert.match(labPreflight,/CLOUDFLARE_ACCOUNT_ID/);

});

test('PDF range parsing accepts only valid single byte ranges',async()=>{
 const {parsePdfRange}=await import('../lib/pdf-range.ts');
 assert.deepEqual(parsePdfRange('bytes=0-65535',100000),{start:0,end:65535});
 assert.deepEqual(parsePdfRange('bytes=99000-',100000),{start:99000,end:99999});
 assert.deepEqual(parsePdfRange('bytes=-500',100000),{start:99500,end:99999});
 for(const input of ['bytes=100000-','bytes=10-9','bytes=0-3,8-10','bytes=-0','bytes=hello-5'])assert.equal(parsePdfRange(input,100000),null);
});


test('automatic transcript branding is disabled for both multipart and legacy upload paths',async()=>{
 const flags=await source('lib/features.ts');
 assert.match(flags,/TRANSCRIPT_BRANDING_ENABLED=false/);
 assert.match(flags,/TRANSCRIPT_BRANDING_MAX_INLINE_BYTES=2\*1024\*1024/);
 const multipart=await source('app/api/resources/multipart/route.ts');
 assert.match(multipart,/TRANSCRIPT_BRANDING_ENABLED&&s\.type==='transcript'/);
 assert.match(multipart,/TRANSCRIPT_BRANDING_MAX_INLINE_BYTES/);
 assert.match(multipart,/addCodeBlueTranscriptPages/);
 assert.match(multipart,/replace\(\/\\\.pdf\$\/i,'-cbc\.pdf'\)/);
 assert.match(multipart,/transcript_branding:branded/);
 assert.match(multipart,/deleteR2Object\(s\.storage_key\)/);
 const legacy=await source('app/api/resources/upload/route.ts');
 assert.match(legacy,/TRANSCRIPT_BRANDING_ENABLED&&type==='transcript'/);
 assert.match(legacy,/TRANSCRIPT_BRANDING_MAX_INLINE_BYTES/);
});


test('member stats route stays bounded and uses single-pass aggregation',async()=>{
 const admin=await source('app/admin/page.tsx');
 const start=admin.indexOf("case 'stats'");
 const end=admin.indexOf("case 'students'",start);
 assert.ok(start>=0&&end>start);
 const block=admin.slice(start,end);
 assert.doesNotMatch(block,/loadResources\(/);
 assert.doesNotMatch(block,/loadVideos\(/);
 assert.match(block,/select\('contributor_member_id,type,created_at'\)/);
 assert.match(block,/select\('contributor_member_id,created_at'\)/);
 assert.match(block,/const aggregate=new Map/);
 assert.match(block,/for\(const r of rr\.data\|\|\[\]\)/);
 assert.match(block,/for\(const v of vv\.data\|\|\[\]\)/);
});


test('high-traffic student routes keep heavy queries bounded and scoped',async()=>{
 const recommendations=await source('lib/recommendations.ts');
 assert.match(recommendations,/limit\(120\)/);
 assert.match(recommendations,/\.in\('resource_id',resourceIds\)/);
 assert.doesNotMatch(recommendations,/resource_ratings'\)\.select\('resource_id,rating'\)\.limit\(5000\)/);

 const topic=await source('app/course/[slug]/topic/[topicId]/page.tsx');
 assert.match(topic,/\.limit\(750\)/);
 assert.match(topic,/\.in\('resource_id',ids\)\.limit\(5000\)/);
 assert.doesNotMatch(topic,/resource_ratings'\)\.select\('resource_id,rating'\)\s*\)/);

 const contributor=await source('app/contributor/[id]/page.tsx');
 assert.match(contributor,/resources'[\s\S]*?\.limit\(500\)/);
 assert.match(contributor,/videos'[\s\S]*?\.limit\(200\)/);
 assert.match(contributor,/\.in\('resource_id',ids\)\.limit\(5000\)/);

 const courses=await source('app/courses/page.tsx');
 assert.match(courses,/resources'\)\.select\('course_id'\)[^\n]*\.limit\(5000\)/);
});
