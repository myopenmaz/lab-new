import { NextResponse } from 'next/server';
import { currentAdmin, can } from '../../../../lib/auth';
import {validDeleteCode} from '../../../../lib/delete-confirmation';
import { supabaseAdmin } from '../../../../lib/supabase';

export async function POST(req:Request){
  const admin = await currentAdmin();
  if(!admin || !can(admin,'manage_topics')) return NextResponse.json({error:'Forbidden'},{status:403});
  const body = await req.json();
  const courseId = String(body.course_id || '');
  const name = String(body.name || '').trim();
  const sortOrder = Number(body.sort_order || 0);
  if(!courseId || !name) return NextResponse.json({error:'Course and topic name are required'},{status:400});
  const {data,error} = await supabaseAdmin().from('course_topics').insert({course_id:courseId,name,sort_order:Number.isFinite(sortOrder)?sortOrder:0}).select().single();
  if(error) return NextResponse.json({error:error.message},{status:400});
  return NextResponse.json({ok:true,topic:data});
}

export async function PATCH(req:Request){
  const admin = await currentAdmin();
  if(!admin || !can(admin,'manage_topics')) return NextResponse.json({error:'Forbidden'},{status:403});
  const body = await req.json();
  const id = String(body.id || '');
  if(!id) return NextResponse.json({error:'Topic id is required'},{status:400});
  const updates:any = {};
  if(body.course_id !== undefined) updates.course_id = String(body.course_id);
  if(body.name !== undefined) updates.name = String(body.name).trim();
  if(body.sort_order !== undefined) updates.sort_order = Number(body.sort_order || 0);
  if(body.active !== undefined) updates.active = !!body.active;
  const {data,error} = await supabaseAdmin().from('course_topics').update(updates).eq('id',id).select().single();
  if(error) return NextResponse.json({error:error.message},{status:400});
  return NextResponse.json({ok:true,topic:data});
}

export async function DELETE(req:Request){
 const admin=await currentAdmin();if(!admin||!can(admin,'manage_topics'))return NextResponse.json({error:'Forbidden'},{status:403});
 const body=await req.json().catch(()=>({}));if(!validDeleteCode(body.confirm))return NextResponse.json({error:'رمز تأكيد الحذف غير صحيح'},{status:400});
 const id=String(body.id||'');if(!id)return NextResponse.json({error:'Topic id is required'},{status:400});
 const {data,error}=await supabaseAdmin().from('course_topics').delete().eq('id',id).select('id').maybeSingle();
 if(error){console.error('CBC topic delete failed',{id,code:error.code,message:error.message});return NextResponse.json({error:'تعذر حذف الفصل'},{status:409})}
 if(!data)return NextResponse.json({error:'Topic not found'},{status:404});
 return NextResponse.json({ok:true,deleted:true});
}
