import {NextResponse} from 'next/server';
import crypto from 'node:crypto';
import {supabaseAdmin} from '../../../../lib/supabase';
import {verifyPassword} from '../../../../lib/password';
import {effectivePasswordHash} from '../../../../lib/primary-admin';
import {sessionTokenHash} from '../../../../lib/auth';
import {clientIp,consumeRateLimit} from '../../../../lib/security-rate-limit';
export async function POST(req:Request){
  let body:any={};try{body=await req.json()}catch{return NextResponse.json({error:'Invalid request'},{status:400})}
  const username=String(body.username||'').trim();const password=String(body.password||'');const ip=clientIp(req);
  if(!/^[A-Za-z0-9._-]{3,40}$/.test(username)||password.length<1||password.length>256)return NextResponse.json({error:'Invalid credentials'},{status:401,headers:{'Cache-Control':'no-store'}});
  const [ipLimit,credentialLimit]=await Promise.all([consumeRateLimit('team-login-ip',[ip],30,15*60,true),consumeRateLimit('team-login-credential',[ip,username.toLowerCase()],8,15*60,true)]);
  if(ipLimit.unavailable||credentialLimit.unavailable)return NextResponse.json({error:'Service temporarily unavailable. Try again later.'},{status:503,headers:{'Cache-Control':'no-store'}});
  if(!ipLimit.allowed||!credentialLimit.allowed){const retryAfter=Math.max(ipLimit.retryAfter,credentialLimit.retryAfter,60);return NextResponse.json({error:'Too many login attempts. Try again later.'},{status:429,headers:{'Retry-After':String(retryAfter),'Cache-Control':'no-store'}})}
  const sb=supabaseAdmin();const {data:user}=await sb.from('admin_users').select('*').ilike('username',username).eq('active',true).is('archived_at',null).maybeSingle();
  const hash=user?effectivePasswordHash(user):'';if(!user||!hash||!verifyPassword(password,hash))return NextResponse.json({error:'Invalid credentials'},{status:401,headers:{'Cache-Control':'no-store'}});
  const token=crypto.randomBytes(32).toString('hex');const expires=new Date(Date.now()+1000*60*60*12).toISOString();
  await sb.from('admin_sessions').insert({token_hash:sessionTokenHash(token),user_id:user.id,expires_at:expires});
  const res=NextResponse.json({ok:true,must_change_password:!!user.must_change_password},{headers:{'Cache-Control':'no-store'}});res.cookies.set('cbc_admin_token',token,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/'});return res;
}
