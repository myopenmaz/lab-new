import {NextResponse} from 'next/server';
import {currentAdmin,can} from '../../../../lib/auth';
import {supabaseAdmin} from '../../../../lib/supabase';
const valid=new Set(['open','reviewing','resolved']);
export async function PATCH(req:Request){
 const a=await currentAdmin();if(!a||!can(a,'moderate_comments'))return NextResponse.json({error:'Forbidden'},{status:403});
 let b:any;try{b=await req.json()}catch{return NextResponse.json({error:'Invalid request'},{status:400})}
 if(!/^[0-9a-f-]{36}$/i.test(String(b.id))||!valid.has(String(b.status))||String(b.resolution_note||'').length>1000)return NextResponse.json({error:'Invalid report update'},{status:400});
 const patch={status:b.status,assigned_to:a.admin_users.id,resolution_note:String(b.resolution_note||'').trim()||null,resolved_at:b.status==='resolved'?new Date().toISOString():null,updated_at:new Date().toISOString()};
 const {data,error}=await supabaseAdmin().from('resource_reports').update(patch).eq('id',b.id).select('id,status,assigned_to,updated_at').maybeSingle();
 if(error||!data){console.error('CBC team report update failed',{id:b.id,code:error?.code,message:error?.message});return NextResponse.json({error:'Could not update report'},{status:error?500:404})}
 return NextResponse.json({ok:true,report:data});
}
