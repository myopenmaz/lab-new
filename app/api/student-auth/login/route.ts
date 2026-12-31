import {NextResponse} from 'next/server';
import {authenticateStudent,startStudentSession,logStudentActivity} from '../../../../lib/student-auth';
import {dbAdmin} from '../../../../lib/db';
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
  let ipLimit:any,credentialLimit:any;
  try{
    [ipLimit,credentialLimit]=await Promise.all([
      consumeRateLimit('student-login-ip',[ip],30,15*60,true),
      consumeRateLimit('student-login-credential',[ip,email],8,15*60,true)
    ]);
  }catch{
    return NextResponse.json({error:'الخدمة غير متاحة مؤقتًا. حاول لاحقًا.'},{status:503,headers:{'Cache-Control':'no-store'}});
  }
  if(ipLimit.unavailable||credentialLimit.unavailable)return NextResponse.json({error:'الخدمة غير متاحة مؤقتًا. حاول لاحقًا.'},{status:503,headers:{'Cache-Control':'no-store'}});
  if(!ipLimit.allowed||!credentialLimit.allowed){
    const retryAfter=Math.max(ipLimit.retryAfter,credentialLimit.retryAfter,60);
    return NextResponse.json({error:'محاولات كثيرة. حاول مرة أخرى لاحقًا.'},{status:429,headers:{'Retry-After':String(retryAfter),'Cache-Control':'no-store'}});
  }
  const {student,error}=await authenticateStudent(email,password);
  if(error){
    console.error('Student login lookup failed',{code:error.code});
    return NextResponse.json({error:'تعذر تسجيل الدخول الآن. حاول مرة أخرى.'},{status:500,headers:{'Cache-Control':'no-store'}});
  }
  if(!student)return NextResponse.json({error:'البريد الإلكتروني أو كلمة المرور غير صحيحة.'},{status:401,headers:{'Cache-Control':'no-store'}});
  if(!student.active)return NextResponse.json({error:'هذا الحساب موقوف. تواصل مع فريق Code Blue.'},{status:403,headers:{'Cache-Control':'no-store'}});
  try{
    await startStudentSession(student.id);
    await dbAdmin().from('students').update({last_login_at:new Date().toISOString()}).eq('id',student.id);
    await logStudentActivity(student.id,'login');
    return NextResponse.json({ok:true},{headers:{'Cache-Control':'no-store'}});
  }catch(error){
    console.error('Student login session failed',error);
    return NextResponse.json({error:'تعذر فتح حساب الطالب الآن. حاول مرة أخرى.'},{status:500,headers:{'Cache-Control':'no-store'}});
  }
}
