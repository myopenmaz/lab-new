import crypto from 'node:crypto';
import {cookies} from 'next/headers';
import {supabaseAdmin} from './supabase';
import {ROLE_PERMISSIONS} from './roles';
export {canPreviewTeamPdf} from './team-access';
export function sessionTokenHash(token:string){return crypto.createHash('sha256').update(token).digest('hex');}
export async function currentAdmin():Promise<any>{
  const token=(await cookies()).get('cbc_admin_token')?.value;if(!token)return null;
  const {data}=await supabaseAdmin().from('admin_sessions').select('id,user_id,expires_at,admin_users(*)').eq('token_hash',sessionTokenHash(token)).gt('expires_at',new Date().toISOString()).maybeSingle();
  if(!data)return null;const raw:any=data;const adminUser=Array.isArray(raw.admin_users)?raw.admin_users[0]:raw.admin_users;
  if(!adminUser||!adminUser.active||adminUser.archived_at)return null;return {...raw,admin_users:adminUser};
}
export function can(admin:any,perm:string){if(!admin?.admin_users||admin.admin_users.must_change_password)return false;const role=String(admin.admin_users.role||'member');if(role==='primary_admin')return true;return !!ROLE_PERMISSIONS[role]?.[perm];}
