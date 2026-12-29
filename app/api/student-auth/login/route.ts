import {NextResponse} from 'next/server';
import {createUserClient} from '../../../../lib/supabase-server';
import {ensureStudentForAuthUser,logStudentActivity} from '../../../../lib/student-auth';
import {clientIp,consumeRateLimit} from '../../../../lib/security-rate-limit';

const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req:Request){
  let body:any={};
  try{body=await req.json()}catch{return NextResponse.json({error:'طلب غير صالح.'},{status:400})}
  const email=String(body.email||'').trim().toLowerCase();
  const password=String(body.password||'');
  if(email.length>254||!emailPattern.test(email)||password.length<8||password.length>128){
    return NextResponse.json({error:'البريد الإلكتروني أو كلمة المرور غير صحيحة.'},{status:401,headers:{'Cache-Control':'no-store'}});
  }
  const ip=clientIp(req);
  const [ipLimit,credentialLimit]=await Promise.all([
    consumeRateLimit('student-login-ip',[ip],30,15*60,true),
    consumeRateLimit('student-login-credential',[ip,email],8,15*60,true)
  ]);
  if(ipLimit.unavailable||credentialLimit.unavailable)return NextResponse.json({error:'الخدمة غير متاحة مؤقتًا. حاول لاحقًا.'},{status:503,headers:{'Cache-Control':'no-store'}});
  if(!ipLimit.allowed||!credentialLimit.allowed){
    const retryAfter=Math.max(ipLimit.retryAfter,credentialLimit.retryAfter,60);
    return NextResponse.json({error:'محاولات كثيرة. حاول مرة أخرى لاحقًا.'},{status:429,headers:{'Retry-After':String(retryAfter),'Cache-Control':'no-store'}});
  }
  const client=await createUserClient();
  const {data,error}=await client.auth.signInWithPassword({email,password});
  if(error||!data.user){
    if((error as any)?.code==='email_not_confirmed'){
      return NextResponse.json({error:'تم إنشاء الحساب، لكن يجب تأكيد البريد الإلكتروني أولًا.'},{status:403,headers:{'Cache-Control':'no-store'}});
    }
    return NextResponse.json({error:'البريد الإلكتروني أو كلمة المرور غير صحيحة.'},{status:401,headers:{'Cache-Control':'no-store'}});
  }
  try{
    const ensured=await ensureStudentForAuthUser(data.user);
    if(ensured.disabled){
      await client.auth.signOut();
      return NextResponse.json({error:'هذا الحساب موقوف. تواصل مع فريق Code Blue.'},{status:403,headers:{'Cache-Control':'no-store'}});
    }
    await logStudentActivity(ensured.student.id,'login');
    return NextResponse.json({ok:true},{headers:{'Cache-Control':'no-store'}});
  }catch(error){
    console.error('Student login provisioning failed',error);
    await client.auth.signOut();
    return NextResponse.json({error:'تعذر فتح حساب الطالب الآن. حاول مرة أخرى.'},{status:500,headers:{'Cache-Control':'no-store'}});
  }
}
