import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { currentAdmin, can } from '../../../../lib/auth';
import {validDeleteCode} from '../../../../lib/delete-confirmation';
import {dbAdmin} from '../../../../lib/db';
import { hashPassword } from '../../../../lib/password';
import { normalizeTeamRole, permissionsForRole, ROLE_LABELS } from '../../../../lib/roles';
import { clientIp, consumeRateLimit } from '../../../../lib/security-rate-limit';
import { isSameOriginRequest } from '../../../../lib/request-security';

const PRIVILEGED_ROLES=['leader','co_leader'];
async function guardMutation(req:Request,admin:any,scope:string,limit:number){
  if(!isSameOriginRequest(req)) return NextResponse.json({error:'Invalid request'},{status:403,headers:{'Cache-Control':'no-store'}});
  const ip=clientIp(req);
  const [ipLimit,userLimit]=await Promise.all([
    consumeRateLimit(`${scope}-ip`,[ip],limit*2,60*60,true),
    consumeRateLimit(`${scope}-user`,[String(admin.admin_users.id)],limit,60*60,true)
  ]);
  if(ipLimit.unavailable||userLimit.unavailable) return NextResponse.json({error:'Service temporarily unavailable. Try again later.'},{status:503,headers:{'Cache-Control':'no-store'}});
  if(!ipLimit.allowed||!userLimit.allowed){
    const retryAfter=Math.max(ipLimit.retryAfter,userLimit.retryAfter,60);
    return NextResponse.json({error:'Too many requests. Try again later.'},{status:429,headers:{'Retry-After':String(retryAfter),'Cache-Control':'no-store'}});
  }
  return null;
}

function safeUser(u:any){
  if(!u) return u;
  const {password_hash,...safe}=u;
  return safe;
}

function generateTemporaryPassword(length=18){
  const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#$!';
  const bytes=crypto.randomBytes(length);
  let random='';
  for(let i=0;i<length;i++) random+=alphabet[bytes[i]%alphabet.length];
  return `C${random.slice(1,-4)}a7!Q`;
}

function credentialsMessage(displayName:string,username:string,password:string,memberCode?:string){
  return `مرحبًا ${displayName} 💙\nأهلًا بك في فريق Code Blue Crew. تم إنشاء حسابك على Code Blue Library.\n\nMember ID: ${memberCode||'-'}\nUsername: ${username}\nPassword: ${password}\n\nعند تسجيل الدخول لأول مرة سيطلب منك الموقع إنشاء كلمة مرور جديدة خاصة بك.\nاحتفظ ببيانات الدخول ولا تشاركها مع أي شخص.`;
}

export async function POST(req:Request){
  const admin=await currentAdmin();
  if(!admin||!can(admin,'manage_users')) return NextResponse.json({error:'Forbidden'},{status:403});
  const blocked=await guardMutation(req,admin,'admin-user-create',10);
  if(blocked) return blocked;
  const body=await req.json();
  const displayName=String(body.display_name||'').trim();
  const role=normalizeTeamRole(body.role);
  if(PRIVILEGED_ROLES.includes(role)&&admin.admin_users.role!=='primary_admin') return NextResponse.json({error:'Primary Administrator only'},{status:403});
  const universityId=String(body.university_id||'').trim()||null;
  if(!displayName) return NextResponse.json({error:'Member name is required'},{status:400});

  const sb=dbAdmin();
  const temporaryPassword=generateTemporaryPassword();
  const placeholder=`pending_${crypto.randomUUID().replace(/-/g,'').slice(0,18)}`;
  const {data:created,error}=await sb.from('admin_users').insert({
    username:placeholder,
    display_name:displayName,
    university_id:universityId,
    password_hash:hashPassword(temporaryPassword),
    role,
    permissions:permissionsForRole(role),
    active:true,
    archived_at:null,
    must_change_password:true,
    temporary_password_issued_at:new Date().toISOString()
  }).select('*').single();
  if(error) return NextResponse.json({error:error.message},{status:400});

  const digits=String(created.member_code||'').replace(/\D/g,'')||crypto.randomInt(1000,9999).toString();
  const username=`cbc${digits.padStart(4,'0')}`.toLowerCase();
  const {data:user,error:updateError}=await sb.from('admin_users').update({username}).eq('id',created.id).select('*').single();
  if(updateError){
    await sb.from('admin_users').delete().eq('id',created.id);
    return NextResponse.json({error:updateError.message},{status:400});
  }

  return NextResponse.json({
    ok:true,
    user:safeUser(user),
    temporary_password:temporaryPassword,
    username,
    copy_message:credentialsMessage(displayName,username,temporaryPassword,user.member_code),
    role_label:ROLE_LABELS[role]
  });
}

export async function PATCH(req:Request){
  const admin=await currentAdmin();
  if(!admin||!can(admin,'manage_users')) return NextResponse.json({error:'Forbidden'},{status:403});
  const blocked=await guardMutation(req,admin,'admin-user-patch',20);
  if(blocked) return blocked;
  const body=await req.json();
  const id=String(body.id||'');
  if(!id) return NextResponse.json({error:'User id is required'},{status:400});

  const sb=dbAdmin();
  const {data:target}=await sb.from('admin_users').select('*').eq('id',id).single();
  if(!target) return NextResponse.json({error:'User not found'},{status:404});
  if(target.role==='primary_admin') return NextResponse.json({error:'The Primary Administrator is protected'},{status:403});

  if(body.action==='reset_password'){
    if(admin.admin_users.role!=='primary_admin') return NextResponse.json({error:'Primary Administrator only'},{status:403});
    const temporaryPassword=generateTemporaryPassword();
    const {data,error}=await sb.from('admin_users').update({
      password_hash:hashPassword(temporaryPassword),
      must_change_password:true,
      temporary_password_issued_at:new Date().toISOString(),
      active:true,
      archived_at:null
    }).eq('id',id).select('*').single();
    if(error) return NextResponse.json({error:error.message},{status:400});
    await sb.from('admin_sessions').delete().eq('user_id',id);
    return NextResponse.json({
      ok:true,
      user:safeUser(data),
      temporary_password:temporaryPassword,
      username:data.username,
      copy_message:credentialsMessage(data.display_name||data.username,data.username,temporaryPassword,data.member_code)
    });
  }

  if(body.action==='restore'){
    const {data,error}=await sb.from('admin_users').update({active:true,archived_at:null}).eq('id',id).select('*').single();
    if(error) return NextResponse.json({error:error.message},{status:400});
    return NextResponse.json({ok:true,user:safeUser(data)});
  }

  const updates:any={};
  if(body.role!==undefined){const role=normalizeTeamRole(body.role);if(role!==target.role&&PRIVILEGED_ROLES.includes(role)&&admin.admin_users.role!=='primary_admin')return NextResponse.json({error:'Primary Administrator only'},{status:403});updates.role=role;updates.permissions=permissionsForRole(role);}
  if(body.active!==undefined) updates.active=!!body.active;
  if(body.display_name!==undefined) updates.display_name=String(body.display_name).trim();
  if(body.university_id!==undefined) updates.university_id=String(body.university_id||'').trim()||null;
  const {data,error}=await sb.from('admin_users').update(updates).eq('id',id).select('*').single();
  if(error) return NextResponse.json({error:error.message},{status:400});
  if(body.active===false) await sb.from('admin_sessions').delete().eq('user_id',id);
  return NextResponse.json({ok:true,user:safeUser(data)});
}

export async function DELETE(req:Request){
 const admin=await currentAdmin();if(!admin||!can(admin,'manage_users'))return NextResponse.json({error:'Forbidden'},{status:403});
 const blocked=await guardMutation(req,admin,'admin-user-delete',10);if(blocked)return blocked;
 const body=await req.json().catch(()=>({}));if(!validDeleteCode(body.confirm))return NextResponse.json({error:'رمز تأكيد الحذف غير صحيح'},{status:400});
 const id=String(body.id||'');if(!id)return NextResponse.json({error:'User id is required'},{status:400});
 const sb=dbAdmin();
 const {data:target}=await sb.from('admin_users').select('id,role').eq('id',id).maybeSingle();
 if(!target) return NextResponse.json({error:'User not found'},{status:404});
 if(target.role==='primary_admin') return NextResponse.json({error:'Primary Administrator is protected'},{status:403});
 if(PRIVILEGED_ROLES.includes(String(target.role))&&admin.admin_users.role!=='primary_admin') return NextResponse.json({error:'Primary Administrator only'},{status:403});
 // Drop active sessions before deleting the Team account. A failed delete keeps
 // the account, but those sessions stay revoked.
 const {error:sessionError}=await sb.from('admin_sessions').delete().eq('user_id',id);
 if(sessionError){console.error('CBC team user session revoke failed',{id,code:sessionError.code});return NextResponse.json({error:'تعذر إلغاء جلسات العضو'},{status:500})}
 const {data:deleted,error}=await sb.from('admin_users').delete().eq('id',id).select('id').maybeSingle();
 if(error){console.error('CBC team user delete failed',{id,code:error.code,message:error.message});return NextResponse.json({error:'تعذر حذف العضو؛ قد تكون لديه سجلات مرتبطة'},{status:409})}
 if(!deleted) return NextResponse.json({error:'User not found'},{status:404});
 return NextResponse.json({ok:true,deleted:true});
}
