import {NextResponse} from 'next/server';
import {currentAdmin,currentAdminTokenHash,issueAdminSession,passwordChangeRequired,revokeAdminSessions} from '../../../../lib/auth';
import {dbAdmin} from '../../../../lib/db';
import {hashPassword,verifyPassword} from '../../../../lib/password';
import {effectivePasswordHash} from '../../../../lib/primary-admin';
import {clientIp,consumeRateLimit} from '../../../../lib/security-rate-limit';
import {isSameOriginRequest} from '../../../../lib/request-security';
export async function POST(req:Request){
  if(!isSameOriginRequest(req))return NextResponse.json({error:'Invalid request'},{status:403,headers:{'Cache-Control':'no-store'}});
  const admin=await currentAdmin();if(!admin?.admin_users)return NextResponse.json({error:'Unauthorized'},{status:401,headers:{'Cache-Control':'no-store'}});
  const userId=String(admin.admin_users.id);
  const ip=clientIp(req);
  const [ipLimit,userLimit]=await Promise.all([
    consumeRateLimit('admin-change-password-ip',[ip],10,15*60,true),
    consumeRateLimit('admin-change-password-user',[userId],5,15*60,true)
  ]);
  if(ipLimit.unavailable||userLimit.unavailable)return NextResponse.json({error:'Service temporarily unavailable. Try again later.'},{status:503,headers:{'Cache-Control':'no-store'}});
  if(!ipLimit.allowed||!userLimit.allowed){const retryAfter=Math.max(ipLimit.retryAfter,userLimit.retryAfter,60);return NextResponse.json({error:'Too many attempts. Try again later.'},{status:429,headers:{'Retry-After':String(retryAfter),'Cache-Control':'no-store'}})}
  const body=await req.json().catch(()=>({}));
  const password=String(body.password||'');const confirm=String(body.confirm_password||body.confirmPassword||'');const current=String(body.current_password||body.currentPassword||'');
  if(password.length<12||password.length>256)return NextResponse.json({error:'New password must be 12-256 characters'},{status:400,headers:{'Cache-Control':'no-store'}});
  if(password!==confirm)return NextResponse.json({error:'Passwords do not match'},{status:400,headers:{'Cache-Control':'no-store'}});
  if(!passwordChangeRequired(admin)){const h=effectivePasswordHash(admin.admin_users);if(!current||!h||!verifyPassword(current,h))return NextResponse.json({error:'Current password is incorrect'},{status:401,headers:{'Cache-Control':'no-store'}})}
  const {error}=await dbAdmin().from('admin_users').update({password_hash:hashPassword(password),must_change_password:false,password_changed_at:new Date().toISOString(),temporary_password_issued_at:null}).eq('id',userId);
  if(error)return NextResponse.json({error:'Could not change the password. Try again later.'},{status:500,headers:{'Cache-Control':'no-store'}});
  // Revoke every other session, then rotate/reissue the current session so
  // the post-change redirect still works with a fresh cookie.
  await revokeAdminSessions(userId,await currentAdminTokenHash()).catch(()=>{});
  await dbAdmin().from('admin_sessions').delete().eq('user_id',userId);
  const {token,expiresAt}=await issueAdminSession(userId);
  const maxAge=Math.max(0,Math.floor((expiresAt.getTime()-Date.now())/1000));
  const res=NextResponse.json({ok:true},{headers:{'Cache-Control':'no-store'}});
  res.cookies.set('cbc_admin_token',token,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',expires:expiresAt,maxAge});
  return res;
}
