import crypto from 'node:crypto';
import {cookies} from 'next/headers';
import {dbAdmin} from './db';
import {ROLE_PERMISSIONS} from './roles';
export {canPreviewTeamPdf} from './team-access';
export function sessionTokenHash(token:string){return crypto.createHash('sha256').update(token).digest('hex');}
export const ADMIN_SESSION_TTL_MS=12*60*60*1000;
export const ADMIN_COOKIE='cbc_admin_token';
export async function currentAdmin():Promise<any>{
  const token=(await cookies()).get(ADMIN_COOKIE)?.value;if(!token)return null;
  const {data}=await dbAdmin().from('admin_sessions').select('id,user_id,expires_at,admin_users(*)').eq('token_hash',sessionTokenHash(token)).gt('expires_at',new Date().toISOString()).maybeSingle();
  if(!data)return null;const raw:any=data;const adminUser=Array.isArray(raw.admin_users)?raw.admin_users[0]:raw.admin_users;
  if(!adminUser||!adminUser.active||adminUser.archived_at)return null;return {...raw,admin_users:adminUser};
}
export function can(admin:any,perm:string){if(!admin?.admin_users||admin.admin_users.must_change_password)return false;const role=String(admin.admin_users.role||'member');if(role==='primary_admin')return true;return !!ROLE_PERMISSIONS[role]?.[perm];}

// Central forced-password-change gate. Raw-currentAdmin endpoints must call
// this (direct role checks bypass can()); only auth-flow endpoints
// (login/logout/change-password) are exempt.
export function passwordChangeRequired(admin:any){
  return !!admin?.admin_users?.must_change_password;
}
export function isActivePrimaryAdminSession(admin:any){
  return passwordChangeRequired(admin) ? false : String(admin?.admin_users?.role||'')==='primary_admin';
}
// Cookie attributes shared by login and session rotation. maxAge always
// matches the server-side session expiry (expires).
export function adminCookieOptions(expiresAt:Date){
  return {
    httpOnly:true,
    secure:process.env.NODE_ENV==='production',
    sameSite:'lax' as const,
    path:'/',
    expires:expiresAt,
    maxAge:Math.max(0,Math.floor((expiresAt.getTime()-Date.now())/1000))
  };
}
export async function issueAdminSession(userId:string){
  const token=crypto.randomBytes(32).toString('hex');
  const expiresAt=new Date(Date.now()+ADMIN_SESSION_TTL_MS);
  const {error}=await dbAdmin().from('admin_sessions').insert({
    token_hash:sessionTokenHash(token),user_id:userId,expires_at:expiresAt.toISOString()
  });
  if(error) throw error;
  return {token,expiresAt};
}
export async function revokeAdminSessions(userId:string,exceptTokenHash?:string){
  let query=dbAdmin().from('admin_sessions').delete().eq('user_id',userId);
  if(exceptTokenHash) query=query.neq('token_hash',exceptTokenHash);
  await query;
}
export async function currentAdminTokenHash(){
  try{
    const token=(await cookies()).get(ADMIN_COOKIE)?.value;
    return token?sessionTokenHash(token):undefined;
  }catch{
    return undefined;
  }
}
