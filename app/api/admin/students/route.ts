import {NextResponse} from 'next/server';
import {currentAdmin,can} from '../../../../lib/auth';
import {createStudentAccount} from '../../../../lib/student-auth';
import {dbAdmin} from '../../../../lib/db';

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
  const {student,error}=await createStudentAccount({email,name,password});
  if(error||!student){
    const duplicate=error?.code==='23505';
    return NextResponse.json({error:duplicate?'Student account already exists':'Could not create student account'},{status:duplicate?409:400});
  }
  return NextResponse.json({ok:true,student:{id:student.id,email:student.email,name:student.name,active:student.active}},{status:201});
}

export async function PATCH(req:Request){
  if(!await authorized())return NextResponse.json({error:'Forbidden'},{status:403});
  let body:any;try{body=await req.json()}catch{return NextResponse.json({error:'Invalid request'},{status:400})}
  const{id,active}=body||{};
  const{data,error}=await dbAdmin().from('students').update({active:!!active}).eq('id',String(id)).select().single();
  if(error)return NextResponse.json({error:error.message},{status:400});
  return NextResponse.json({ok:true,student:data});
}
