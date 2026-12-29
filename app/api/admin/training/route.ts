import {NextResponse} from 'next/server';
import {currentAdmin,can} from '../../../../lib/auth';
import {supabaseAdmin} from '../../../../lib/supabase';
import {validDeleteCode} from '../../../../lib/delete-confirmation';

export async function POST(req:Request){
  const a=await currentAdmin();
  if(!a||!can(a,'manage_training')) return NextResponse.json({error:'Forbidden'},{status:403});
  const b=await req.json();
  const title=String(b.title||'').trim();
  if(!title) return NextResponse.json({error:'Course title is required'},{status:400});
  const {data,error}=await supabaseAdmin().from('training_courses').insert({
    title,
    description:String(b.description||''),
    image_url:String(b.image_url||'')||null,
    starts_at:b.starts_at||null,
    registration_url:String(b.registration_url||'')||null,
    registration_status:['active','closed','coming_soon'].includes(String(b.registration_status))?String(b.registration_status):'active',
    published:b.published!==false,
    sort_order:Number(b.sort_order||0),
    archived_at:null,
    updated_at:new Date().toISOString()
  }).select().single();
  if(error) return NextResponse.json({error:error.message},{status:400});
  return NextResponse.json({ok:true,training:data});
}

export async function PATCH(req:Request){
  const a=await currentAdmin();
  if(!a||!can(a,'manage_training')) return NextResponse.json({error:'Forbidden'},{status:403});
  const b=await req.json();
  const id=String(b.id||'');
  if(!id) return NextResponse.json({error:'ID required'},{status:400});
  const u:any={updated_at:new Date().toISOString()};
  for(const k of ['title','description','image_url','registration_url']) if(b[k]!==undefined) u[k]=String(b[k]||'')||null;
  if(b.registration_status!==undefined){
    const status=String(b.registration_status);
    if(!['active','closed','coming_soon'].includes(status)) return NextResponse.json({error:'Invalid registration status'},{status:400});
    u.registration_status=status;
  }
  if(b.starts_at!==undefined) u.starts_at=b.starts_at||null;
  if(b.published!==undefined) u.published=!!b.published;
  if(b.sort_order!==undefined) u.sort_order=Number(b.sort_order||0);
  if(b.action==='restore'){u.archived_at=null;u.published=b.published!==undefined?!!b.published:true;}
  const {data,error}=await supabaseAdmin().from('training_courses').update(u).eq('id',id).select().single();
  if(error) return NextResponse.json({error:error.message},{status:400});
  return NextResponse.json({ok:true,training:data});
}

export async function DELETE(req:Request){
  const a=await currentAdmin();
  if(!a||!can(a,'manage_training')) return NextResponse.json({error:'Forbidden'},{status:403});
  const b=await req.json().catch(()=>({}));
  if(!validDeleteCode(b.confirm)) return NextResponse.json({error:'رمز تأكيد الحذف غير صحيح'},{status:400});
  const id=String(b.id||'');
  if(!id) return NextResponse.json({error:'ID required'},{status:400});
  const {data,error}=await supabaseAdmin().from('training_courses').delete().eq('id',id).select('id').maybeSingle();
  if(error){console.error('CBC training delete failed',{id,code:error.code,message:error.message});return NextResponse.json({error:'تعذر حذف الدورة'},{status:409})}
  if(!data)return NextResponse.json({error:'Training course not found'},{status:404});
  return NextResponse.json({ok:true,deleted:true});
}
