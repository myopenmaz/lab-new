import {NextResponse} from 'next/server';
import {createStudentAccount,startStudentSession,logStudentActivity} from '../../../../lib/student-auth';
import {clientIp,consumeRateLimit} from '../../../../lib/security-rate-limit';

const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req:Request){
  let body:any={};
  try{body=await req.json()}catch{return NextResponse.json({error:'طلب غير صالح.'},{status:400})}
  const name=String(body.name||'').trim().replace(/\s+/g,' ');
  const email=String(body.email||'').trim().toLowerCase();
  const password=String(body.password||'');
  if(name.length<2||name.length>80)return NextResponse.json({error:'اكتب اسمًا صحيحًا.'},{status:400});
  if(email.length>254||!emailPattern.test(email))return NextResponse.json({error:'اكتب بريدًا إلكترونيًا صحيحًا.'},{status:400});
  if(password.length<8||password.length>128)return NextResponse.json({error:'كلمة المرور يجب أن تكون بين 8 و128 حرفًا.'},{status:400});
  const ip=clientIp(req);
  let ipLimit:any,emailLimit:any;
  try{
    [ipLimit,emailLimit]=await Promise.all([
      consumeRateLimit('student-signup-ip',[ip],10,60*60,true),
      consumeRateLimit('student-signup-email',[ip,email],4,60*60,true)
    ]);
  }catch{
    return NextResponse.json({error:'الخدمة غير متاحة مؤقتًا. حاول لاحقًا.'},{status:503,headers:{'Cache-Control':'no-store'}});
  }
  if(ipLimit.unavailable||emailLimit.unavailable)return NextResponse.json({error:'الخدمة غير متاحة مؤقتًا. حاول لاحقًا.'},{status:503,headers:{'Cache-Control':'no-store'}});
  if(!ipLimit.allowed||!emailLimit.allowed){
    const retryAfter=Math.max(ipLimit.retryAfter,emailLimit.retryAfter,60);
    return NextResponse.json({error:'محاولات إنشاء حساب كثيرة. حاول لاحقًا.'},{status:429,headers:{'Retry-After':String(retryAfter),'Cache-Control':'no-store'}});
  }
  const {student,error}=await createStudentAccount({email,name,password});
  if(error||!student){
    const duplicate=error?.code==='23505';
    return NextResponse.json(
      {error:duplicate?'تعذر إنشاء الحساب بهذا البريد. جرّب تسجيل الدخول إذا كان لديك حساب.':'تعذر إنشاء الحساب. تحقق من البيانات وحاول مرة أخرى.'},
      {status:duplicate?409:400,headers:{'Cache-Control':'no-store'}}
    );
  }
  try{
    await startStudentSession(student.id);
    await logStudentActivity(student.id,'signup');
    return NextResponse.json({ok:true},{headers:{'Cache-Control':'no-store'}});
  }catch(error){
    console.error('Student signup session failed',error);
    return NextResponse.json({error:'تم إنشاء الحساب لكن تعذر تسجيل الدخول تلقائيًا. جرّب تسجيل الدخول.'},{status:500,headers:{'Cache-Control':'no-store'}});
  }
}
