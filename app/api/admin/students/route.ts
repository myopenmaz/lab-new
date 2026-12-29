import {NextResponse} from 'next/server';
import {currentAdmin,can} from '../../../../lib/auth';
import {ensureStudentForAuthUser} from '../../../../lib/student-auth';
import {supabaseAdmin} from '../../../../lib/supabase';

async function authorized(){const a=await currentAdmin();return a&&can(a,'manage_students')?a:null}

export async function POST(req:Request){
  if(!await authorized())return NextResponse.json({error:'Forbidden'},{status:403});
  let body:any;try{body=await req.json()}catch{return NextResponse.json({error:'Invalid request'},{status:400})}
  const email=String(body?.email||'').trim().toLowerCase();
  const name=String(body?.name||'').trim();
  const password=String(body?.password||'');
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||name.length<2||name.length>80||password.length<12||password.length>128){
    return NextResponse.json({error:'Invalid student account details'},{status:400});
  }
  const sb=supabaseAdmin();
  const {data,error}=await sb.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{full_name:name,cbc_lab_synthetic:true}});
  if(error||!data.user)return NextResponse.json({error:'Could not create student account'},{status:error?.status===422?409:400});
  try{
    const result=await ensureStudentForAuthUser(data.user);
    return NextResponse.json({ok:true,student:{id:result.student.id,email:result.student.email,name:result.student.name,active:result.student.active}},{status:201});
  }catch{
    const cleanup=await sb.auth.admin.deleteUser(data.user.id).catch(()=>({error:new Error('cleanup_failed')}));
    if(cleanup.error)console.error('CBC LAB synthetic student auth cleanup failed',{userId:data.user.id});
    return NextResponse.json({error:'Could not initialize student profile'},{status:500});
  }
}

export async function PATCH(req:Request){
  if(!await authorized())return NextResponse.json({error:'Forbidden'},{status:403});
  let body:any;try{body=await req.json()}catch{return NextResponse.json({error:'Invalid request'},{status:400})}
  const{id,active}=body||{};
  const{data,error}=await supabaseAdmin().from('students').update({active:!!active}).eq('id',String(id)).select().single();
  if(error)return NextResponse.json({error:error.message},{status:400});
  return NextResponse.json({ok:true,student:data});
}
