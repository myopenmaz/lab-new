import {NextResponse} from 'next/server';
import {currentAdmin,can} from '../../../../../../lib/auth';
import {supabaseAdmin} from '../../../../../../lib/supabase';
import {createR2ObjectKey,putR2Object,deleteR2Object} from '../../../../../../lib/r2';
import {addCodeBlueTranscriptPages} from '../../../../../../lib/pdf-brand';

export const runtime='nodejs';
const MAX_PDF_BYTES=50*1024*1024;

export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){
 const admin=await currentAdmin();if(!admin||!can(admin,'edit_resources'))return NextResponse.json({error:'Forbidden'},{status:403});
 const {id}=await params;
 const form=await req.formData(),file=form.get('file');
 if(!(file instanceof File)||!file.name.toLowerCase().endsWith('.pdf')||file.size<=0||file.size>MAX_PDF_BYTES)return NextResponse.json({error:'اختر ملف PDF صالحًا لا يتجاوز 50 MB'},{status:400});
 const magic=new Uint8Array(await file.slice(0,5).arrayBuffer());if(String.fromCharCode(...magic)!=='%PDF-')return NextResponse.json({error:'الملف ليس PDF صالحًا'},{status:400});
 const sb=supabaseAdmin();
 const {data:resource}=await sb.from('resources').select('id,course_id,type,chapter,contributor_name,storage_key,published,archived_at,courses!inner(name)').eq('id',id).is('deleting_at',null).maybeSingle();
 if(!resource||resource.archived_at)return NextResponse.json({error:'Resource not found'},{status:404});
 const course=Array.isArray(resource.courses)?resource.courses[0]:resource.courses;
 const newKey=createR2ObjectKey(resource.course_id,resource.type);
 let payload:ReadableStream|Uint8Array=file.stream(),size=file.size;
 try{
  if(resource.type==='transcript'){
   const output=await addCodeBlueTranscriptPages(await file.arrayBuffer(),{courseName:course?.name,chapter:resource.chapter,contributor:resource.contributor_name,originalFilename:file.name});
   payload=output;size=output.byteLength;
  }
  const put=await putR2Object(newKey,payload,'application/pdf');
  const {data,error}=await sb.from('resources').update({storage_key:newKey,storage_etag:put.etag||null,file_size_bytes:size,original_filename:file.name,updated_at:new Date().toISOString()}).eq('id',id).eq('storage_key',resource.storage_key).is('deleting_at',null).select('id,original_filename,file_size_bytes,updated_at').maybeSingle();
  if(error||!data)throw error||new Error('Could not update resource');
  if(resource.storage_key&&resource.storage_key!==newKey)await deleteR2Object(resource.storage_key).catch(e=>console.warn('Could not remove replaced R2 object',e));
  await sb.from('activity_logs').insert({actor_user_id:admin.admin_users.id,actor_username:admin.admin_users.username,actor_name:admin.admin_users.display_name||admin.admin_users.username,action:'resource_replaced',entity_type:'resource',entity_id:id,entity_label:file.name,details:{previous_storage_key:resource.storage_key,new_storage_key:newKey}});
  return NextResponse.json({ok:true,resource:data});
 }catch(error:any){
  await deleteR2Object(newKey).catch(()=>undefined);
  console.error('Resource replacement failed',{resourceId:id,name:error?.name||'UnknownError',message:error?.message||'Unknown'});
  return NextResponse.json({error:'تعذر استبدال الملف. بقي الملف الحالي دون تغيير.'},{status:500});
 }
}
