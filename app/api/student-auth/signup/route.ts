import {NextResponse} from 'next/server';
import {createUserClient} from '../../../../lib/supabase-server';
import {ensureStudentForAuthUser,logStudentActivity} from '../../../../lib/student-auth';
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
  const [ipLimit,emailLimit]=await Promise.all([
    consumeRateLimit('student-signup-ip',[ip],10,60*60,true),
    consumeRateLimit('student-signup-email',[ip,email],4,60*60,true)
  ]);
  if(ipLimit.unavailable||emailLimit.unavailable)return NextResponse.json({error:'الخدمة غير متاحة مؤقتًا. حاول لاحقًا.'},{status:503,headers:{'Cache-Control':'no-store'}});
  if(!ipLimit.allowed||!emailLimit.allowed){
    const retryAfter=Math.max(ipLimit.retryAfter,emailLimit.retryAfter,60);
    return NextResponse.json({error:'محاولات إنشاء حساب كثيرة. حاول لاحقًا.'},{status:429,headers:{'Retry-After':String(retryAfter),'Cache-Control':'no-store'}});
  }
  const client=await createUserClient();
  const {data,error}=await client.auth.signUp({email,password,options:{data:{full_name:name,name}}});
  if(error){
    const status=error.status===422?409:400;
    const message=status===409?'تعذر إنشاء الحساب بهذا البريد. جرّب تسجيل الدخول إذا كان لديك حساب.':'تعذر إنشاء الحساب. تحقق من البيانات وحاول مرة أخرى.';
    return NextResponse.json({error:message},{status,headers:{'Cache-Control':'no-store'}});
  }
  if(!data.user)return NextResponse.json({error:'تعذر إنشاء الحساب الآن.'},{status:500,headers:{'Cache-Control':'no-store'}});
  if(!data.session){
    return NextResponse.json({ok:true,requiresEmailConfirmation:true},{headers:{'Cache-Control':'no-store'}});
  }
  try{
    const ensured=await ensureStudentForAuthUser(data.user);
    if(ensured.disabled){
      await client.auth.signOut();
      return NextResponse.json({error:'هذا الحساب موقوف. تواصل مع فريق Code Blue.'},{status:403,headers:{'Cache-Control':'no-store'}});
    }
    await logStudentActivity(ensured.student.id,'signup');
    return NextResponse.json({ok:true},{headers:{'Cache-Control':'no-store'}});
  }catch(error){
    console.error('Student signup provisioning failed',error);
    await client.auth.signOut();
    return NextResponse.json({error:'تم إنشاء بيانات الدخول لكن تعذر تجهيز حساب الطالب. حاول تسجيل الدخول.'},{status:500,headers:{'Cache-Control':'no-store'}});
  }
}
