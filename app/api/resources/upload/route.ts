import {NextResponse} from 'next/server';
import {currentAdmin,can} from '../../../../lib/auth';
import {supabaseAdmin} from '../../../../lib/supabase';
import {RESOURCE_TYPES,RESOURCE_TYPE_LABELS} from '../../../../lib/constants';
import {createR2ObjectKey,putR2Object,deleteR2Object} from '../../../../lib/r2';
import {notifyCourseFollowers} from '../../../../lib/notifications';
import {addCodeBlueTranscriptPages} from '../../../../lib/pdf-brand';
import {TRANSCRIPT_BRANDING_ENABLED,TRANSCRIPT_BRANDING_MAX_INLINE_BYTES} from '../../../../lib/features';

export const runtime='nodejs';
// Compatibility path for cached clients. New UI uses /api/resources/multipart.
const MAX_LEGACY_BYTES=8*1024*1024;

export async function POST(req:Request){
  let key='';
  try{
    const admin=await currentAdmin();
    if(!admin||!can(admin,'add_resources'))return NextResponse.json({error:'Forbidden'},{status:403});
    const form=await req.formData();
    const file=form.get('file');
    const courseId=String(form.get('course_id')||'');
    const chapter=String(form.get('chapter')||'').trim();
    const type=String(form.get('type')||'');
    let contributorId=String(form.get('contributor_member_id')||admin.admin_users.id);
    if(!(file instanceof File)||!courseId||!RESOURCE_TYPES.includes(type as any))return NextResponse.json({error:'Invalid upload data'},{status:400});
    if(!file.name.toLowerCase().endsWith('.pdf')||!['application/pdf','application/octet-stream',''].includes(file.type))return NextResponse.json({error:'PDF files only'},{status:400});
    if(file.size<=0||file.size>MAX_LEGACY_BYTES)return NextResponse.json({error:'حد مسار الرفع القديم 8 MB. حدّث الصفحة لاستخدام الرفع المقسّم'},{status:400});
    const magic=new Uint8Array(await file.slice(0,5).arrayBuffer());
    if(String.fromCharCode(...magic)!=='%PDF-')return NextResponse.json({error:'الملف ليس PDF صالحًا'},{status:400});

    const sb=supabaseAdmin();
    const [{data:course},{data:memberRow}]=await Promise.all([
      sb.from('courses').select('id,name').eq('id',courseId).is('archived_at',null).maybeSingle(),
      sb.from('admin_users').select('id,display_name,username').eq('id',contributorId).maybeSingle()
    ]);
    if(!course)return NextResponse.json({error:'Course not found'},{status:400});
    let member:any=memberRow;
    if(!member||!member.display_name&&!member.username)return NextResponse.json({error:'اختر منشئًا صالحًا للملف'},{status:400});

    key=createR2ObjectKey(courseId,type);
    let payload:ReadableStream|Uint8Array=file.stream();
    let finalSize=file.size;
    const branded=TRANSCRIPT_BRANDING_ENABLED&&type==='transcript'&&file.size<=TRANSCRIPT_BRANDING_MAX_INLINE_BYTES;
    if(branded){
      try{
        const original=await file.arrayBuffer();
        const output=await addCodeBlueTranscriptPages(original,{
          courseName:course.name,
          chapter,
          contributor:member.display_name||member.username,
          originalFilename:file.name
        });
        payload=output;
        finalSize=output.byteLength;
      }catch(error){
        console.error('Transcript branding failed',{
          name:error instanceof Error?error.name:'UnknownError',
          message:error instanceof Error?error.message:String(error)
        });
        return NextResponse.json({error:'تعذر تجهيز غلاف CBC لهذا الملف. لم يتم حفظ الملف؛ حاول مرة أخرى.'},{status:400});
      }
    }

    const put=await putR2Object(key,payload,'application/pdf');
    const {data,error}=await sb.from('resources').insert({
      course_id:courseId,
      chapter,
      type,
      contributor_name:member.display_name||member.username,
      contributor_member_id:contributorId,
      uploaded_by_member_id:admin.admin_users.id,
      storage_key:key,
      storage_etag:put.etag||null,
      file_size_bytes:finalSize,
      original_filename:file.name,
      published:true,
      archived_at:null,
      updated_at:new Date().toISOString()
    }).select('*,courses(name,slug)').single();
    if(error)throw error;

    const joined:any=Array.isArray((data as any).courses)?(data as any).courses[0]:(data as any).courses;
    await Promise.allSettled([
      notifyCourseFollowers(courseId,{
        kind:'resource',
        title:`محتوى جديد في ${joined?.name||'المادة'}`,
        body:`${RESOURCE_TYPE_LABELS[type]}: ${data.original_filename}`,
        href:`/resource/${data.id}`,
        entityType:'resource',
        entityId:data.id
      }),
      sb.from('activity_logs').insert({
        actor_user_id:admin.admin_users.id,
        actor_username:admin.admin_users.username,
        actor_name:admin.admin_users.display_name||admin.admin_users.username,
        action:'resource_created',
        entity_type:'resource',
        entity_id:data.id,
        entity_label:data.original_filename,
        details:{course_id:courseId,type,storage:'r2',transcript_branding:branded}
      })
    ]);
    return NextResponse.json({ok:true,resource:data,transcript_branding:branded});
  }catch(e:any){
    if(key)await deleteR2Object(key).catch(()=>undefined);
    console.error('R2 upload error',{name:e?.name||'UnknownError',message:e?.message||'Unknown',code:e?.code||null});
    return NextResponse.json({error:'تعذر حفظ الملف. حاول مرة أخرى أو أبلغ فريق CBC.'},{status:500});
  }
}
