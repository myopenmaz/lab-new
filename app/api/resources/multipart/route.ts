import {NextResponse} from 'next/server';
import {currentAdmin,can} from '../../../../lib/auth';
import {supabaseAdmin} from '../../../../lib/supabase';
import {RESOURCE_TYPES,RESOURCE_TYPE_LABELS} from '../../../../lib/constants';
import {createR2ObjectKey,headR2Object,deleteR2Object,getR2Object,putR2Object} from '../../../../lib/r2';
import {PART_BYTES,maxPdfBytes,expectedPartBytes} from '../../../../lib/upload-policy';
import {notifyCourseFollowers} from '../../../../lib/notifications';
import {addCodeBlueTranscriptPages} from '../../../../lib/pdf-brand';
import {TRANSCRIPT_BRANDING_ENABLED,TRANSCRIPT_BRANDING_MAX_INLINE_BYTES} from '../../../../lib/features';

export const runtime='nodejs';
type Part={partNumber:number;etag:string};
const reply=(error:string,status=400)=>NextResponse.json({error},{status});
async function bucket(){const {env}=await import('cloudflare:workers');return env.CBC_FILES;}

async function authorized(){
  const admin=await currentAdmin();
  return admin&&can(admin,'add_resources')?admin:null;
}
async function session(req:Request,admin:any){
  const id=new URL(req.url).searchParams.get('id');
  if(!id||!/^[0-9a-f-]{36}$/i.test(id))return null;
  const {data,error}=await supabaseAdmin().from('resource_upload_sessions').select('*')
    .eq('id',id).eq('owner_member_id',admin.admin_users.id).maybeSingle();
  if(error)throw error;
  return data;
}
async function finish(s:any,admin:any){
  const sb=supabaseAdmin();
  const branded=TRANSCRIPT_BRANDING_ENABLED&&s.type==='transcript'&&Number(s.file_size_bytes)<=TRANSCRIPT_BRANDING_MAX_INLINE_BYTES;
  const finalKey=branded?s.storage_key.replace(/\.pdf$/i,'-cbc.pdf'):s.storage_key;

  const {data:existing}=await sb.from('resources').select('*,courses(name,slug)')
    .eq('storage_key',finalKey).maybeSingle();
  if(existing){
    await sb.from('resource_upload_sessions').update({status:'completed',resource_id:existing.id}).eq('id',s.id);
    if(branded&&finalKey!==s.storage_key)await deleteR2Object(s.storage_key).catch(()=>undefined);
    return NextResponse.json({ok:true,resource:existing,transcript_branding:branded});
  }

  const sourceHead=await headR2Object(s.storage_key);
  if(!sourceHead||sourceHead.size!==Number(s.file_size_bytes)){
    if(sourceHead)await deleteR2Object(s.storage_key);
    await sb.from('resource_upload_sessions').update({status:'aborted'}).eq('id',s.id);
    return reply('فشل التحقق من حجم الملف في R2؛ لم يتم نشره.',500);
  }

  const [{data:member},{data:course}]=await Promise.all([
    sb.from('admin_users').select('id,display_name,username')
      .eq('id',s.contributor_member_id).maybeSingle(),
    sb.from('courses').select('id,name').eq('id',s.course_id).maybeSingle()
  ]);
  if(!member)return reply('المساهم غير موجود',400);
  if(!course)return reply('المادة غير موجودة',400);

  let head=sourceHead;
  if(branded){
    try{
      const alreadyBranded=await headR2Object(finalKey);
      if(alreadyBranded){
        head=alreadyBranded;
      }else{
        const source=await getR2Object(s.storage_key);
        if(!source)throw new Error('Source transcript disappeared from R2');
        const output=await addCodeBlueTranscriptPages(await source.arrayBuffer(),{
          courseName:course.name,
          chapter:s.chapter,
          contributor:member.display_name||member.username,
          originalFilename:s.original_filename
        });
        await putR2Object(finalKey,output,'application/pdf');
        const verified=await headR2Object(finalKey);
        if(!verified||verified.size!==output.byteLength){
          if(verified)await deleteR2Object(finalKey).catch(()=>undefined);
          throw new Error('Branded transcript verification failed');
        }
        head=verified;
      }
    }catch(error){
      console.error('Multipart transcript branding failed',{
        name:error instanceof Error?error.name:'UnknownError',
        message:error instanceof Error?error.message:String(error)
      });
      return reply('تعذر تجهيز غلاف CBC لهذا التفريغ. بقي الملف محفوظًا مؤقتًا ويمكن إعادة محاولة الإنهاء.',500);
    }
  }

  const {data,error}=await sb.from('resources').insert({
    course_id:s.course_id,chapter:s.chapter,type:s.type,
    contributor_name:member.display_name||member.username,
    contributor_member_id:s.contributor_member_id,
    uploaded_by_member_id:s.owner_member_id,
    storage_key:finalKey,storage_etag:head.etag||null,
    file_size_bytes:head.size,original_filename:s.original_filename,
    published:true,archived_at:null,updated_at:new Date().toISOString()
  }).select('*,courses(name,slug)').single();

  if(error){
    const {data:again}=await sb.from('resources').select('*,courses(name,slug)')
      .eq('storage_key',finalKey).maybeSingle();
    if(again){
      await sb.from('resource_upload_sessions').update({status:'completed',resource_id:again.id}).eq('id',s.id);
      if(branded&&finalKey!==s.storage_key)await deleteR2Object(s.storage_key).catch(()=>undefined);
      return NextResponse.json({ok:true,resource:again,transcript_branding:branded});
    }
    await deleteR2Object(finalKey).catch(()=>undefined);
    if(finalKey!==s.storage_key)await deleteR2Object(s.storage_key).catch(()=>undefined);
    await sb.from('resource_upload_sessions').update({status:'aborted'}).eq('id',s.id);
    throw error;
  }

  await sb.from('resource_upload_sessions').update({status:'completed',resource_id:data.id}).eq('id',s.id);
  if(branded&&finalKey!==s.storage_key)await deleteR2Object(s.storage_key).catch(()=>undefined);

  const joined:any=Array.isArray(data.courses)?data.courses[0]:data.courses;
  await Promise.allSettled([
    notifyCourseFollowers(s.course_id,{
      kind:'resource',title:`محتوى جديد في ${joined?.name||'المادة'}`,
      body:`${RESOURCE_TYPE_LABELS[s.type]}: ${data.original_filename}`,
      href:`/resource/${data.id}`,entityType:'resource',entityId:data.id
    }),
    sb.from('activity_logs').insert({
      actor_user_id:admin.admin_users.id,actor_username:admin.admin_users.username,
      actor_name:admin.admin_users.display_name||admin.admin_users.username,
      action:'resource_created',entity_type:'resource',entity_id:data.id,
      entity_label:data.original_filename,
      details:{course_id:s.course_id,type:s.type,storage:'r2-multipart',transcript_branding:branded}
    })
  ]);
  return NextResponse.json({ok:true,resource:data,transcript_branding:branded});
}

export async function POST(req:Request){
  try{
    const admin=await authorized();if(!admin)return reply('Forbidden',403);
    const action=new URL(req.url).searchParams.get('action')||'create';
    const sb=supabaseAdmin();
    if(action==='create'){
      // R2 also aborts uncompleted multipart uploads after seven days.
      // Sweep a bounded number of expired CBC sessions on normal upload traffic.
      const {data:expired}=await sb.from('resource_upload_sessions')
        .select('id,storage_key,r2_upload_id').eq('status','pending')
        .lt('expires_at',new Date().toISOString()).limit(5);
      for(const stale of expired||[]){
        await (await bucket()).resumeMultipartUpload(stale.storage_key,stale.r2_upload_id).abort().catch(()=>undefined);
        await sb.from('resource_upload_sessions').update({status:'aborted'}).eq('id',stale.id).eq('status','pending');
      }
      const input=await req.json();
      const courseId=String(input.course_id||'');
      const type=String(input.type||'');
      const chapter=String(input.chapter||'').trim().slice(0,240);
      const filename=String(input.original_filename||'');
      const size=Number(input.file_size_bytes);
      const contributorId=String(input.contributor_member_id||admin.admin_users.id);
      if(!/^[0-9a-f-]{36}$/i.test(courseId)||!RESOURCE_TYPES.includes(type as any)
        ||!filename.toLowerCase().endsWith('.pdf')||filename.length>240
        ||!Number.isSafeInteger(size)||size<5||size>maxPdfBytes())return reply('بيانات PDF أو حجم الملف غير صالح');
      const [{data:course},{data:member}]=await Promise.all([
        sb.from('courses').select('id').eq('id',courseId).is('archived_at',null).maybeSingle(),
        sb.from('admin_users').select('id').eq('id',contributorId).eq('active',true).is('archived_at',null).maybeSingle()
      ]);
      if(!course||!member)return reply('المادة أو المساهم غير صالح');
      const key=createR2ObjectKey(courseId,type);
      const upload=await (await bucket()).createMultipartUpload(key,{httpMetadata:{contentType:'application/pdf'}});
      const {data,error}=await sb.from('resource_upload_sessions').insert({
        owner_member_id:admin.admin_users.id,contributor_member_id:contributorId,
        course_id:courseId,chapter,type,original_filename:filename,file_size_bytes:size,
        storage_key:key,r2_upload_id:upload.uploadId
      }).select('id,parts').single();
      if(error){await upload.abort().catch(()=>undefined);throw error;}
      return NextResponse.json({id:data.id,partBytes:PART_BYTES,maxBytes:maxPdfBytes(),parts:data.parts});
    }
    if(action!=='complete')return reply('Invalid action');
    const s=await session(req,admin);if(!s)return reply('Upload session not found',404);
    if(s.status==='completed')return finish(s,admin);
    if(s.status==='aborted')return reply('Upload session was cancelled',409);
    if(new Date(s.expires_at).getTime()<Date.now())return reply('Upload session expired',410);
    const count=Math.ceil(Number(s.file_size_bytes)/PART_BYTES);
    const parts:Part[]=Array.from({length:count},(_,i)=>({partNumber:i+1,etag:String(s.parts?.[String(i+1)]||'')}));
    if(parts.some(p=>!p.etag))return reply('لم تكتمل جميع أجزاء الملف');
    if(s.status==='pending'){
      const {data:claimed,error}=await sb.from('resource_upload_sessions').update({status:'finalizing'})
        .eq('id',s.id).eq('status','pending').select('id').maybeSingle();
      if(error)throw error;
      if(!claimed)return reply('يجري إنهاء الرفع؛ أعد المحاولة بعد لحظات',409);
    }
    if(!await headR2Object(s.storage_key)){
      try{await (await bucket()).resumeMultipartUpload(s.storage_key,s.r2_upload_id).complete(parts);}
      catch(e){
        const head=await headR2Object(s.storage_key);
        if(!head)throw e; // Retry can recover a completion whose response was lost.
      }
    }
    return await finish(s,admin);
  }catch(e:any){
    console.error('CBC multipart POST',{name:e?.name,message:e?.message});
    return reply('تعذر إكمال الرفع. احتفظ بقائمة الملفات وأعد المحاولة.',500);
  }
}

export async function PUT(req:Request){
  try{
    const admin=await authorized();if(!admin)return reply('Forbidden',403);
    const s=await session(req,admin);if(!s)return reply('Upload session not found',404);
    if(s.status!=='pending'||new Date(s.expires_at).getTime()<Date.now())return reply('Upload session unavailable',409);
    const partNumber=Number(new URL(req.url).searchParams.get('part'));
    const expected=expectedPartBytes(Number(s.file_size_bytes),partNumber);
    if(!expected||Number(req.headers.get('content-length'))>expected)return reply('Invalid part size',400);
    const bytes=await req.arrayBuffer();
    if(bytes.byteLength!==expected)return reply('Incomplete part',400);
    if(partNumber===1){
      const magic=new TextDecoder().decode(bytes.slice(0,5));
      if(magic!=='%PDF-')return reply('الملف ليس PDF صالحًا',400);
    }
    const part=await (await bucket()).resumeMultipartUpload(s.storage_key,s.r2_upload_id)
      .uploadPart(partNumber,bytes);
    const parts={...(s.parts||{}),[String(partNumber)]:part.etag};
    const {error}=await supabaseAdmin().from('resource_upload_sessions').update({parts})
      .eq('id',s.id).eq('status','pending');
    if(error)throw error;
    return NextResponse.json({partNumber,etag:part.etag});
  }catch(e:any){
    console.error('CBC multipart PUT',{name:e?.name,message:e?.message});
    return reply('تعذر رفع جزء من الملف؛ أعد المحاولة.',500);
  }
}

export async function GET(req:Request){
  try{
    const admin=await authorized();if(!admin)return reply('Forbidden',403);
    const id=new URL(req.url).searchParams.get('id');
    if(!id)return NextResponse.json({partBytes:PART_BYTES,maxBytes:maxPdfBytes()});
    const s=await session(req,admin);if(!s)return reply('Upload session not found',404);
    const {data:resource}=s.resource_id?await supabaseAdmin().from('resources')
      .select('*,courses(name,slug)').eq('id',s.resource_id).maybeSingle():{data:null};
    return NextResponse.json({id:s.id,status:s.status,parts:s.parts,resource,
      file_size_bytes:s.file_size_bytes,original_filename:s.original_filename,
      resource_id:s.resource_id,expires_at:s.expires_at,partBytes:PART_BYTES,maxBytes:maxPdfBytes()});
  }catch(e:any){console.error('CBC multipart GET',e);return reply('تعذر قراءة حالة الرفع',500);}
}

export async function DELETE(req:Request){
  try{
    const admin=await authorized();if(!admin)return reply('Forbidden',403);
    const s=await session(req,admin);if(!s)return reply('Upload session not found',404);
    if(s.status==='completed'||s.status==='finalizing')return reply('يجري نشر الملف أو نُشر بالفعل',409);
    if(s.status==='pending'){
      await (await bucket()).resumeMultipartUpload(s.storage_key,s.r2_upload_id).abort().catch(()=>undefined);
    }
    await supabaseAdmin().from('resource_upload_sessions').update({status:'aborted'}).eq('id',s.id);
    return NextResponse.json({ok:true});
  }catch(e:any){console.error('CBC multipart DELETE',e);return reply('تعذر إلغاء الرفع',500);}
}
