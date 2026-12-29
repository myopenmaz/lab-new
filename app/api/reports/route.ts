import {NextResponse} from 'next/server';
import {currentStudent} from '../../../lib/student-auth';
import {currentAdmin,canPreviewTeamPdf} from '../../../lib/auth';
import {supabaseAdmin} from '../../../lib/supabase';
import {consumeRateLimit} from '../../../lib/security-rate-limit';

const reasons=new Set(['pdf_unavailable','wrong_file','wrong_category','missing_pages','duplicate','incorrect_metadata','broken_page','other']);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req:Request){
 let b:any;
 try{b=await req.json()}catch{return NextResponse.json({error:'Invalid report'},{status:400})}

 const team=b?.portal==='team'?await currentAdmin():null;
 const student=team?null:await currentStudent();
 if(!student&&!canPreviewTeamPdf(team))return NextResponse.json({error:'Unauthorized'},{status:401});

 const reason=String(b.reason||'');
 const resourceId=b.resourceId?String(b.resourceId):null;
 const message=String(b.message||'').trim();
 const route=String(b.route||'').slice(0,240);

 if(!reasons.has(reason)||message.length>1000||resourceId&&!uuid.test(resourceId)||route&&!route.startsWith('/')||route.startsWith('//')){
  return NextResponse.json({error:'Invalid report fields'},{status:400});
 }

 const sb=supabaseAdmin();

 if(resourceId){
  const {data:r,error:resourceError}=await sb.from('resources')
   .select('id,courses!inner(published,archived_at)')
   .eq('id',resourceId)
   .eq('published',true)
   .is('archived_at',null)
   .eq('courses.published',true)
   .is('courses.archived_at',null)
   .maybeSingle();
  if(resourceError){
   console.error('CBC report material lookup failed',{code:resourceError.code,message:resourceError.message,details:resourceError.details,hint:resourceError.hint,resourceId});
   return NextResponse.json({error:'تعذر التحقق من الملف قبل إرسال البلاغ.'},{status:500});
  }
  if(!r)return NextResponse.json({error:'Material not found'},{status:404});
 }

 const actor=student?.student.id||team.admin_users.id;
 const limit=await consumeRateLimit('cbc-report',[actor],5,3600);
 if(!limit.allowed)return NextResponse.json({error:'حاول مجددًا لاحقًا'},{status:429});

 if(student&&resourceId){
  const {data:existing,error:duplicateError}=await sb.from('resource_reports')
   .select('id')
   .eq('reporter_student_id',student.student.id)
   .eq('resource_id',resourceId)
   .eq('reason',reason)
   .in('status',['open','reviewing'])
   .maybeSingle();
  if(duplicateError){
   console.error('CBC report duplicate lookup failed',{code:duplicateError.code,message:duplicateError.message,details:duplicateError.details,hint:duplicateError.hint});
   return NextResponse.json({error:'تعذر التحقق من البلاغات السابقة.'},{status:500});
  }
  if(existing)return NextResponse.json({ok:true,duplicate:true});
 }

 const {data:saved,error}=await sb.from('resource_reports').insert({
  reporter_student_id:student?.student.id||null,
  reporter_member_id:team?.admin_users.id||null,
  resource_id:resourceId,
  reason,
  message:message||null,
  route:route||null
 }).select('id').single();

 if(error){
  if(error.code==='23505')return NextResponse.json({ok:true,duplicate:true});
  console.error('CBC report insert failed',{
   code:error.code,
   message:error.message,
   details:error.details,
   hint:error.hint,
   actorType:student?'student':'team',
   hasResource:!!resourceId
  });
  return NextResponse.json({error:'تعذر إرسال البلاغ. حاول مجددًا.'},{status:500});
 }
 if(!saved?.id){console.error('CBC report insert returned without an id',{actorType:student?'student':'team',resourceId});return NextResponse.json({error:'تعذر التأكد من وصول البلاغ. أعد المحاولة.'},{status:500});}
 return NextResponse.json({ok:true,id:saved.id});
}
