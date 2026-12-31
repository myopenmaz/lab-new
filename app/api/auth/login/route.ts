import {NextResponse} from 'next/server';
import {dbAdmin} from '../../../../lib/db';
import {verifyPassword} from '../../../../lib/password';
import {effectivePasswordHash} from '../../../../lib/primary-admin';
import {issueAdminSession} from '../../../../lib/auth';
import {clientIp,consumeRateLimit} from '../../../../lib/security-rate-limit';
import {ADMIN_USERNAME_PATTERN,isSameOriginRequest,usernameLookupVariants,usernameMatches} from '../../../../lib/request-security';
export async function POST(req:Request){
  if(!isSameOriginRequest(req))return NextResponse.json({error:'Invalid request'},{status:403,headers:{'Cache-Control':'no-store'}});
  let body:any={};try{body=await req.json()}catch{return NextResponse.json({error:'Invalid request'},{status:400})}
  const username=String(body.username||'').trim();const password=String(body.password||'');const ip=clientIp(req);
  if(!ADMIN_USERNAME_PATTERN.test(username)||password.length<1||password.length>256)return NextResponse.json({error:'Invalid credentials'},{status:401,headers:{'Cache-Control':'no-store'}});
  let ipLimit:any,credentialLimit:any;
  try{
    [ipLimit,credentialLimit]=await Promise.all([consumeRateLimit('team-login-ip',[ip],30,15*60,true),consumeRateLimit('team-login-credential',[ip,username.toLowerCase()],8,15*60,true)]);
  }catch{
    return NextResponse.json({error:'Service temporarily unavailable. Try again later.'},{status:503,headers:{'Cache-Control':'no-store'}});
  }
  if(ipLimit.unavailable||credentialLimit.unavailable)return NextResponse.json({error:'Service temporarily unavailable. Try again later.'},{status:503,headers:{'Cache-Control':'no-store'}});
  if(!ipLimit.allowed||!credentialLimit.allowed){const retryAfter=Math.max(ipLimit.retryAfter,credentialLimit.retryAfter,60);return NextResponse.json({error:'Too many login attempts. Try again later.'},{status:429,headers:{'Retry-After':String(retryAfter),'Cache-Control':'no-store'}})}
  const sb=dbAdmin();
  // Exact case-normalized lookup: IN (...) over exact variants, then JS
  // verification. No ILIKE/LIKE, so '_'/'%' in input cannot widen the match.
  const {data:rows}=await sb.from('admin_users').select('*').in('username',usernameLookupVariants(username)).eq('active',true).is('archived_at',null);
  const matches=(Array.isArray(rows)?rows:[]).filter((candidate:any)=>usernameMatches(candidate.username,username));
  const user=matches.length===1?matches[0]:null;
  const hash=user?effectivePasswordHash(user):'';if(!user||!hash||!verifyPassword(password,hash))return NextResponse.json({error:'Invalid credentials'},{status:401,headers:{'Cache-Control':'no-store'}});
  const {token,expiresAt}=await issueAdminSession(user.id);
  const maxAge=Math.max(0,Math.floor((expiresAt.getTime()-Date.now())/1000));
  const res=NextResponse.json({ok:true,must_change_password:!!user.must_change_password},{headers:{'Cache-Control':'no-store'}});
  res.cookies.set('cbc_admin_token',token,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',expires:expiresAt,maxAge});
  return res;
}
