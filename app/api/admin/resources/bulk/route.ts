import {NextResponse} from 'next/server';
import {currentAdmin,can} from '../../../../../lib/auth';
import {supabaseAdmin} from '../../../../../lib/supabase';
import {RESOURCE_TYPES} from '../../../../../lib/constants';
import {deleteR2Object} from '../../../../../lib/r2';
import {deleteResourceWithObject} from '../../../../../lib/resource-deletion';
import {validDeleteCode} from '../../../../../lib/delete-confirmation';
export async function POST(req:Request){
 const a=await currentAdmin();if(!a)return NextResponse.json({error:'Forbidden'},{status:403});
 const b=await req.json().catch(()=>({})),action=String(b.action||''),ids=Array.isArray(b.ids)?[...new Set(b.ids.map(String).filter(Boolean))] as string[]:[];
 if(!ids.length)return NextResponse.json({error:'No files selected'},{status:400});
 if(ids.length>200)return NextResponse.json({error:'Maximum 200 files per action'},{status:400});
 const sb=supabaseAdmin();
 if(action==='delete'){
  if(!can(a,'delete_resources'))return NextResponse.json({error:'Forbidden'},{status:403});
  if(!validDeleteCode(b.confirm))return NextResponse.json({error:'رمز تأكيد الحذف غير صحيح'},{status:400});
  const deleted:string[]=[],failed:{id:string;error:string}[]=[];
  for(const id of ids){
   const result=await deleteResourceWithObject(sb,id,deleteR2Object);
   if(result.ok===true)deleted.push(id);
   else failed.push({id,error:result.error});
  }
  if(!deleted.length&&failed.length)return NextResponse.json({error:failed[0].error,failed},{status:409});
  return NextResponse.json({ok:true,deleted,count:deleted.length,failed});
 }
 if(action==='move'){
  if(!can(a,'edit_resources'))return NextResponse.json({error:'Forbidden'},{status:403});
  const nextCourse=b.course_id?String(b.course_id):null,nextType=b.type?String(b.type):null;
  if(nextType&&!RESOURCE_TYPES.includes(nextType as any))return NextResponse.json({error:'Invalid type'},{status:400});
  if(!nextCourse&&!nextType&&b.chapter===undefined)return NextResponse.json({error:'Choose at least one change'},{status:400});
  const u:any={updated_at:new Date().toISOString()};if(nextCourse)u.course_id=nextCourse;if(nextType)u.type=nextType;if(b.chapter!==undefined)u.chapter=String(b.chapter||'');
  const {data,error}=await sb.from('resources').update(u).in('id',ids).is('deleting_at',null).select('id');
  if(error)return NextResponse.json({error:error.message},{status:400});
  return NextResponse.json({ok:true,moved:(data||[]).map((x:any)=>x.id),failed:[],count:data?.length||0});
 }
 return NextResponse.json({error:'Invalid bulk action'},{status:400});
}
