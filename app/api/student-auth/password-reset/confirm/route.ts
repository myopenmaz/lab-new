import {NextResponse} from 'next/server';
import {dbAdmin} from '../../../../../lib/db';
import {hashPassword} from '../../../../../lib/password';
import {
  consumePasswordResetToken,
  deletePasswordResetTokensForStudent,
  hashPasswordResetToken,
  isValidPasswordResetTokenFormat,
  revokeStudentSessions
} from '../../../../../lib/password-reset';
import {clientIp,consumeRateLimit} from '../../../../../lib/security-rate-limit';
import {isSameOriginRequest} from '../../../../../lib/request-security';

function invalidToken(){
  return NextResponse.json({error:'This reset link is invalid, expired, or already used.'},{status:400,headers:{'Cache-Control':'no-store'}});
}

export async function POST(req:Request){
  if(!isSameOriginRequest(req)){
    return NextResponse.json({error:'Invalid request'},{status:403,headers:{'Cache-Control':'no-store'}});
  }
  let body:any={};
  try{body=await req.json()}catch{return NextResponse.json({error:'Invalid request'},{status:400,headers:{'Cache-Control':'no-store'}})}
  const token=String(body?.token||'');
  const password=String(body?.password||'');
  const confirmPassword=String(body?.confirmPassword||'');
  if(!isValidPasswordResetTokenFormat(token)){
    return NextResponse.json({error:'This reset link is invalid, expired, or already used.'},{status:400,headers:{'Cache-Control':'no-store'}});
  }
  if(password.length<8||password.length>128){
    return NextResponse.json({error:'Password must be 8-128 characters.'},{status:400,headers:{'Cache-Control':'no-store'}});
  }
  if(password!==confirmPassword){
    return NextResponse.json({error:'Passwords do not match.'},{status:400,headers:{'Cache-Control':'no-store'}});
  }
  const ip=clientIp(req);
  const [ipLimit,tokenLimit]=await Promise.all([
    consumeRateLimit('student-password-reset-confirm-ip',[ip],10,15*60,true),
    consumeRateLimit('student-password-reset-confirm-token',[ip,hashPasswordResetToken(token)],8,15*60,true)
  ]);
  if(ipLimit.unavailable||tokenLimit.unavailable){
    return NextResponse.json({error:'Service temporarily unavailable. Try again later.'},{status:503,headers:{'Cache-Control':'no-store'}});
  }
  if(!ipLimit.allowed||!tokenLimit.allowed){
    const retryAfter=Math.max(ipLimit.retryAfter,tokenLimit.retryAfter,60);
    return NextResponse.json({error:'Too many attempts. Try again later.'},{status:429,headers:{'Retry-After':String(retryAfter),'Cache-Control':'no-store'}});
  }
  try{
    // Atomic single-use consumption: only the first caller whose UPDATE
    // matches an unused, unexpired row proceeds.
    const consumed=await consumePasswordResetToken(token);
    if(!consumed) return invalidToken();
    const sb=dbAdmin();
    const {data:student}=await sb.from('students').select('id,auth_user_id,active').eq('id',consumed.student_id).maybeSingle();
    if(!student||!student.active||!student.auth_user_id) return invalidToken();
    const {error}=await sb.from('student_auth_users')
      .update({password_hash:hashPassword(password)})
      .eq('id',student.auth_user_id);
    if(error) return NextResponse.json({error:'Could not reset the password. Try again later.'},{status:500,headers:{'Cache-Control':'no-store'}});
    await revokeStudentSessions(String(student.id));
    await deletePasswordResetTokensForStudent(String(student.id)).catch(()=>{});
    return NextResponse.json({ok:true},{headers:{'Cache-Control':'no-store'}});
  }catch{
    return NextResponse.json({error:'Could not reset the password. Try again later.'},{status:500,headers:{'Cache-Control':'no-store'}});
  }
}
