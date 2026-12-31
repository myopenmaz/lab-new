import {NextResponse} from 'next/server';
import {dbAdmin} from '../../../../../lib/db';
import {passwordResetEmailStatus,sendPasswordResetEmail} from '../../../../../lib/email';
import {
  createPasswordResetToken,
  hashPasswordResetToken,
  invalidatePasswordResetTokenByHash,
  normalizeResetEmail,
  STUDENT_EMAIL_PATTERN
} from '../../../../../lib/password-reset';
import {clientIp,consumeRateLimit} from '../../../../../lib/security-rate-limit';
import {isSameOriginRequest,trustedOrigin} from '../../../../../lib/request-security';

const GENERIC_MESSAGE='If that email is registered, a password-reset link will be sent when email delivery is available.';

function genericOk(){
  return NextResponse.json({ok:true,message:GENERIC_MESSAGE},{headers:{'Cache-Control':'no-store'}});
}

export async function POST(req:Request){
  if(!isSameOriginRequest(req)){
    return NextResponse.json({error:'Invalid request'},{status:403,headers:{'Cache-Control':'no-store'}});
  }
  let body:any={};
  try{body=await req.json()}catch{return NextResponse.json({error:'Invalid request'},{status:400,headers:{'Cache-Control':'no-store'}})}
  const email=normalizeResetEmail(body?.email);
  if(email.length>254||!STUDENT_EMAIL_PATTERN.test(email)){
    return NextResponse.json({error:'Enter a valid email address.'},{status:400,headers:{'Cache-Control':'no-store'}});
  }
  const ip=clientIp(req);
  const [ipLimit,emailLimit]=await Promise.all([
    consumeRateLimit('student-password-reset-ip',[ip],10,15*60,true),
    consumeRateLimit('student-password-reset-email',[ip,email],3,15*60,true)
  ]);
  if(ipLimit.unavailable||emailLimit.unavailable){
    return NextResponse.json({error:'Service temporarily unavailable. Try again later.'},{status:503,headers:{'Cache-Control':'no-store'}});
  }
  if(!ipLimit.allowed||!emailLimit.allowed){
    const retryAfter=Math.max(ipLimit.retryAfter,emailLimit.retryAfter,60);
    return NextResponse.json({error:'Too many reset requests. Try again later.'},{status:429,headers:{'Retry-After':String(retryAfter),'Cache-Control':'no-store'}});
  }
  try{
    const sb=dbAdmin();
    const {data:authUser}=await sb.from('student_auth_users').select('id,email').eq('email',email).maybeSingle();
    if(!authUser) return genericOk();
    const {data:student}=await sb.from('students').select('id,active').eq('auth_user_id',authUser.id).maybeSingle();
    if(!student||!student.active) return genericOk();

    // Never create a usable token when mail cannot be delivered.
    const mailStatus=await passwordResetEmailStatus();
    if(!mailStatus.configured) return genericOk();

    const origin=trustedOrigin(req);
    if(!origin) return genericOk();
    const token=await createPasswordResetToken(String(student.id),ip);
    const resetUrl=`${origin}/reset-password?token=${token}`;
    const sent=await sendPasswordResetEmail({to:email,resetUrl});
    if(!sent.sent){
      await invalidatePasswordResetTokenByHash(hashPasswordResetToken(token)).catch(()=>{});
    }
    return genericOk();
  }catch{
    return genericOk();
  }
}
