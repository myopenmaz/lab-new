import {supabaseAdmin} from './supabase';
import {createUserClient} from './supabase-server';

type AuthUser={id:string;email?:string|null;user_metadata?:Record<string,unknown>};

export async function currentStudent(){
  try{
    const client=await createUserClient();
    const {data:{user}}=await client.auth.getUser();
    if(!user)return null;
    const {data:student}=await supabaseAdmin().from('students').select('*').eq('auth_user_id',user.id).eq('active',true).maybeSingle();
    return student?{student}:null;
  }catch{return null}
}

export async function ensureStudentForAuthUser(user:AuthUser){
  if(!user?.id||!user.email)throw new Error('Authenticated student is missing email');
  const sb=supabaseAdmin();
  const {data:existing,error:readError}=await sb.from('students').select('*').eq('auth_user_id',user.id).maybeSingle();
  if(readError)throw readError;
  if(existing){
    if(!existing.active)return {student:existing,disabled:true};
    const {data:student,error:updateError}=await sb.from('students').update({last_login_at:new Date().toISOString()}).eq('id',existing.id).select().single();
    if(updateError)throw updateError;
    return {student,disabled:false};
  }
  const meta=user.user_metadata||{};
  const rawName=String(meta.full_name||meta.name||user.email.split('@')[0]||'Student').trim();
  const name=(rawName||'Student').slice(0,80);
  const {data:student,error}=await sb.from('students').insert({
    auth_user_id:user.id,
    email:user.email.toLowerCase(),
    name,
    avatar_url:null,
    active:true,
    last_login_at:new Date().toISOString()
  }).select().single();
  if(error)throw error;
  return {student,disabled:false};
}

export async function logStudentActivity(studentId:string,action:string,resourceId?:string|null,details:any={}){
  try{await supabaseAdmin().from('student_activity_logs').insert({student_id:studentId,action,resource_id:resourceId||null,details:details||{}})}catch{}
}
