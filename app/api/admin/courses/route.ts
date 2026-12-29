import {NextResponse} from 'next/server';
import {currentAdmin,can} from '../../../../lib/auth';
import {validDeleteCode} from '../../../../lib/delete-confirmation';
import {supabaseAdmin} from '../../../../lib/supabase';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function cleanSlug(v:string){return v.trim().toLowerCase().replace(/[^a-z0-9-]+/g,'-').replace(/^-+|-+$/g,'').replace(/-+/g,'-')}

export async function POST(req:Request){
 const a=await currentAdmin();
 if(!a||!can(a,'manage_courses'))return NextResponse.json({error:'Forbidden'},{status:403});

 let b:any;
 try{b=await req.json()}catch{return NextResponse.json({error:'Invalid request'},{status:400})}

 const sb=supabaseAdmin();
 let official:any=null;
 const officialId=String(b.curriculum_course_id||'').trim();
 if(officialId){
  if(!uuid.test(officialId))return NextResponse.json({error:'Invalid curriculum course'},{status:400});
  const {data,error}=await sb.from('curriculum_courses')
   .select('id,code,name,credits,cbc_course_id,version_id,curriculum_versions!inner(active)')
   .eq('id',officialId)
   .eq('curriculum_versions.active',true)
   .maybeSingle();
  if(error){
   console.error('CBC official course lookup failed',{code:error.code,message:error.message});
   return NextResponse.json({error:'تعذر قراءة الخطة الرسمية'},{status:500});
  }
  if(!data)return NextResponse.json({error:'المساق غير موجود في الخطة النشطة'},{status:404});
  if(data.cbc_course_id)return NextResponse.json({error:'هذا المساق الرسمي مرتبط بمادة CBC بالفعل'},{status:409});
  official=data;
 }

 const name=official?.name||String(b.name||'').trim();
 const requestedSlug=String(b.slug||'').trim();
 const slug=cleanSlug(requestedSlug||(official?`course-${official.code}`:name));
 if(!name||!slug)return NextResponse.json({error:'Course name and slug are required'},{status:400});

 const {data,error}=await sb.from('courses').insert({
  name,
  slug,
  description:String(b.description||''),
  short_description:String(b.short_description||''),
  icon_key:String(b.icon_key||'book'),
  category:String(b.category||'all'),
  sort_order:Number(b.sort_order||0),
  published:b.published!==false,
  archived_at:null,
  updated_at:new Date().toISOString()
 }).select().single();

 if(error)return NextResponse.json({error:error.message},{status:400});

 if(official){
  const {error:linkError}=await sb.from('curriculum_courses').update({cbc_course_id:data.id}).eq('id',official.id).is('cbc_course_id',null);
  if(linkError){
   console.error('CBC official course link failed',{code:linkError.code,message:linkError.message,curriculumCourseId:official.id,courseId:data.id});
   await sb.from('courses').delete().eq('id',data.id);
   return NextResponse.json({error:'تم إلغاء الإنشاء لأن ربط المادة بالخطة الرسمية فشل'},{status:500});
  }
 }

 return NextResponse.json({ok:true,course:data,official:official?{id:official.id,code:official.code,name:official.name,credits:official.credits}:null});
}

export async function PATCH(req:Request){
 const a=await currentAdmin();
 if(!a||!can(a,'manage_courses'))return NextResponse.json({error:'Forbidden'},{status:403});
 const b=await req.json(),id=String(b.id||'');
 if(!id)return NextResponse.json({error:'Course id is required'},{status:400});
 const u:any={updated_at:new Date().toISOString()};
 for(const k of ['name','description','short_description','icon_key','category'])if(b[k]!==undefined)u[k]=String(b[k]||'').trim();
 if(b.slug!==undefined)u.slug=cleanSlug(String(b.slug));
 if(b.sort_order!==undefined)u.sort_order=Number(b.sort_order||0);
 if(b.published!==undefined)u.published=!!b.published;
 if(b.action==='restore'){u.archived_at=null;u.published=b.published!==undefined?!!b.published:true}
 const {data,error}=await supabaseAdmin().from('courses').update(u).eq('id',id).select().single();
 if(error)return NextResponse.json({error:error.message},{status:400});
 return NextResponse.json({ok:true,course:data});
}

export async function DELETE(req:Request){
 const a=await currentAdmin();if(!a||!can(a,'manage_courses'))return NextResponse.json({error:'Forbidden'},{status:403});
 const b=await req.json().catch(()=>({}));if(!validDeleteCode(b.confirm))return NextResponse.json({error:'رمز تأكيد الحذف غير صحيح'},{status:400});
 const id=String(b.id||'');if(!id)return NextResponse.json({error:'Course id is required'},{status:400});
 const sb=supabaseAdmin();
 const {count,error:lookupError}=await sb.from('resources').select('id',{head:true,count:'exact'}).eq('course_id',id);
 if(lookupError){console.error('CBC course resource lookup failed',{id,code:lookupError.code});return NextResponse.json({error:'تعذر التحقق من ملفات المساق'},{status:500})}
 if(count)return NextResponse.json({error:'احذف ملفات المساق أولًا، ثم احذف المساق. لن تُحذف ملفات R2 تلقائيًا مع المساق.'},{status:409});
 const {count:activeUploads,error:uploadLookupError}=await sb.from('resource_upload_sessions')
  .select('id',{head:true,count:'exact'}).eq('course_id',id).in('status',['pending','finalizing']);
 if(uploadLookupError){console.error('CBC course upload lookup failed',{id,code:uploadLookupError.code});return NextResponse.json({error:'تعذر التحقق من عمليات الرفع'},{status:500})}
 if(activeUploads)return NextResponse.json({error:'يوجد رفع ملف نشط لهذا المساق. أكمله أو ألغِه قبل حذف المساق.'},{status:409});
 const {error:terminalUploadError}=await sb.from('resource_upload_sessions').delete()
  .eq('course_id',id).in('status',['completed','aborted']);
 if(terminalUploadError){console.error('CBC terminal upload cleanup failed',{id,code:terminalUploadError.code});return NextResponse.json({error:'تعذر تنظيف سجلات الرفع المكتملة'},{status:500})}
 const {data:deleted,error}=await sb.from('courses').delete().eq('id',id).select('id').maybeSingle();
 if(error){console.error('CBC course delete failed',{id,code:error.code,message:error.message});return NextResponse.json({error:'تعذر حذف المادة؛ قد تكون مرتبطة بسجلات أخرى'},{status:409})}
 if(!deleted)return NextResponse.json({error:'Course not found'},{status:404});
 return NextResponse.json({ok:true,deleted:true});
}
