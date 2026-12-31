import crypto from 'node:crypto';
import {cookies} from 'next/headers';
import {dbAdmin} from './db';
import {hashPassword,verifyPassword} from './password';

type AuthUser={id:string;email?:string|null;user_metadata?:Record<string,unknown>};
type StudentAuthResult={student:any|null;error:{code?:string;message?:string}|null};

const STUDENT_COOKIE='cbc_student_token';
const SESSION_TTL_MS=30*24*60*60*1000;

function tokenHash(token:string){
  return crypto.createHash('sha256').update(token).digest('hex');
}

function cookieOptions(expiresAt:Date){
  return {
    httpOnly:true,
    secure:process.env.NODE_ENV==='production',
    sameSite:'lax' as const,
    path:'/',
    expires:expiresAt,
    maxAge:Math.max(0,Math.floor((expiresAt.getTime()-Date.now())/1000))
  };
}

export async function revokeAllStudentSessions(studentId:string){
  await dbAdmin().from('student_sessions').delete().eq('student_id',studentId);
}

export async function currentStudent(){
  try{
    const token=(await cookies()).get(STUDENT_COOKIE)?.value;
    if(!token||token.length!==64)return null;
    const sb=dbAdmin();
    const {data:session,error}=await sb.from('student_sessions')
      .select('student_id,expires_at')
      .eq('token_hash',tokenHash(token))
      .gt('expires_at',new Date().toISOString())
      .maybeSingle();
    if(error||!session)return null;
    const {data:student,error:studentError}=await sb.from('students')
      .select('*')
      .eq('id',session.student_id)
      .eq('active',true)
      .maybeSingle();
    if(studentError||!student)return null;
    return {student};
  }catch{
    return null;
  }
}

export async function startStudentSession(studentId:string){
  const sb=dbAdmin();
  const token=crypto.randomBytes(32).toString('hex');
  const expiresAt=new Date(Date.now()+SESSION_TTL_MS);
  const {error}=await sb.from('student_sessions').insert({
    token_hash:tokenHash(token),
    student_id:studentId,
    expires_at:expiresAt.toISOString()
  });
  if(error)throw error;
  const store=await cookies();
  store.set(STUDENT_COOKIE,token,cookieOptions(expiresAt));
}

export async function clearStudentSession(){
  try{
    const store=await cookies();
    const token=store.get(STUDENT_COOKIE)?.value;
    if(token&&token.length===64){
      await dbAdmin().from('student_sessions').delete().eq('token_hash',tokenHash(token));
    }
    store.delete(STUDENT_COOKIE);
  }catch{}
}

export async function ensureStudentForAuthUser(user:AuthUser){
  if(!user?.id||!user.email)throw new Error('Authenticated student is missing email');
  const sb=dbAdmin();
  const {data:existing,error:readError}=await sb.from('students').select('*').eq('auth_user_id',user.id).maybeSingle();
  if(readError)throw readError;
  if(existing){
    if(!existing.active)return {student:existing,disabled:true};
    const {data:student,error:updateError}=await sb.from('students')
      .update({last_login_at:new Date().toISOString()})
      .eq('id',existing.id)
      .select()
      .single();
    if(updateError)throw updateError;
    return {student,disabled:false};
  }
  const meta=user.user_metadata||{};
  const rawName=String(meta.full_name||meta.name||user.email.split('@')[0]||'Student').trim();
  const name=(rawName||'Student').slice(0,80);
  const {data:student,error}=await sb.from('students').insert({
    auth_user_id:user.id,
    email:String(user.email).toLowerCase(),
    name,
    avatar_url:null,
    active:true,
    last_login_at:new Date().toISOString()
  }).select().single();
  if(error)throw error;
  return {student,disabled:false};
}

export async function createStudentAccount(input:{email:string;name:string;password:string}):Promise<StudentAuthResult>{
  const email=input.email.trim().toLowerCase();
  const name=input.name.trim().slice(0,80)||email.split('@')[0]||'Student';
  const sb=dbAdmin();
  const {data:authUser,error:authError}=await sb.from('student_auth_users').insert({
    email,
    password_hash:hashPassword(input.password)
  }).select('id,email').single();
  if(authError||!authUser)return {student:null,error:authError||{code:'AUTH_INSERT_FAILED',message:'Could not create auth user'}};
  try{
    const ensured=await ensureStudentForAuthUser({id:authUser.id,email,user_metadata:{full_name:name}});
    return {student:ensured.student,error:null};
  }catch(error:any){
    const cleanup=await sb.from('student_auth_users').delete().eq('id',authUser.id);
    if(cleanup.error)console.error('Student auth cleanup failed',{userId:authUser.id,code:cleanup.error.code});
    return {student:null,error:{code:error?.code||'STUDENT_INSERT_FAILED',message:error?.message||'Could not create student profile'}};
  }
}

export async function authenticateStudent(email:string,password:string):Promise<{student:any|null;error:{code?:string;message?:string}|null}>{
  const sb=dbAdmin();
  const {data:authUser,error:authError}=await sb.from('student_auth_users')
    .select('id,email,password_hash')
    .eq('email',email.trim().toLowerCase())
    .maybeSingle();
  if(authError)return {student:null,error:authError};
  if(!authUser||!verifyPassword(password,String(authUser.password_hash)))return {student:null,error:null};
  const {data:student,error:studentError}=await sb.from('students')
    .select('*')
    .eq('auth_user_id',authUser.id)
    .maybeSingle();
  if(studentError)return {student:null,error:studentError};
  return {student:student||null,error:null};
}

export async function logStudentActivity(studentId:string,action:string,resourceId?:string|null,details:any={}){
  try{await dbAdmin().from('student_activity_logs').insert({student_id:studentId,action,resource_id:resourceId||null,details:details||{}})}catch{}
}
