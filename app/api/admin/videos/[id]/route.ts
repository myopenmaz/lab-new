import {NextResponse} from 'next/server';
import {currentAdmin,can} from '../../../../../lib/auth';
import {validDeleteCode} from '../../../../../lib/delete-confirmation';
import {supabaseAdmin} from '../../../../../lib/supabase';

export async function PATCH(req:Request,{params}:{params:Promise<{id:string}>}){
  const a=await currentAdmin();
  if(!a||!can(a,'edit_videos')) return NextResponse.json({error:'Forbidden'},{status:403});
  const {id}=await params;
  const b=await req.json();
  const u:any={updated_at:new Date().toISOString()};
  for(const k of ['course_id','topic','title','youtube_url']) if(b[k]!==undefined) u[k]=String(b[k]||'').trim();
  if(b.published!==undefined) u.published=!!b.published;
  if(b.action==='restore'){u.archived_at=null;u.published=b.published!==undefined?!!b.published:true;}
  if(b.contributor_member_id!==undefined){
    const {data:m}=await supabaseAdmin().from('admin_users').select('id,display_name,username').eq('id',String(b.contributor_member_id)).maybeSingle();
    if(!m) return NextResponse.json({error:'Contributor not found'},{status:400});
    u.contributor_member_id=m.id;u.contributor_name=m.display_name||m.username;
  }
  const {data,error}=await supabaseAdmin().from('videos').update(u).eq('id',id).select('*,courses(name)').single();
  if(error) return NextResponse.json({error:error.message},{status:400});
  return NextResponse.json({ok:true,video:data});
}

export async function DELETE(req:Request,{params}:{params:Promise<{id:string}>}){
 const a=await currentAdmin();if(!a||!can(a,'delete_videos'))return NextResponse.json({error:'Forbidden'},{status:403});
 const b=await req.json().catch(()=>({}));if(!validDeleteCode(b.confirm))return NextResponse.json({error:'رمز تأكيد الحذف غير صحيح'},{status:400});
 const {id}=await params,sb=supabaseAdmin();
 const {data,error}=await sb.from('videos').delete().eq('id',id).select('id').maybeSingle();
 if(error){console.error('CBC video delete failed',{id,code:error.code,message:error.message});return NextResponse.json({error:'تعذر حذف الفيديو'},{status:409})}
 if(!data)return NextResponse.json({error:'Video not found'},{status:404});
 return NextResponse.json({ok:true,deleted:true});
}
