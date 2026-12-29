import {NextResponse} from 'next/server';
import {currentStudent} from '../../../../../../lib/student-auth';
import {supabaseAdmin} from '../../../../../../lib/supabase';
import {getR2Object,headR2Object} from '../../../../../../lib/r2';
import {parsePdfRange} from '../../../../../../lib/pdf-range';

export const runtime='nodejs';

export async function GET(req:Request,{params}:{params:Promise<{id:string}>}){
  const student=await currentStudent();
  if(!student)return NextResponse.json({error:'Unauthorized'},{status:401});
  const {id}=await params;
  const {data:resource,error}=await supabaseAdmin().from('resources')
    .select('storage_key,courses!inner(published,archived_at)')
    .eq('id',id).eq('published',true).is('archived_at',null)
    .eq('courses.published',true).is('courses.archived_at',null).maybeSingle();
  if(error)console.error('CBC Student PDF metadata lookup failed',{resourceId:id,code:error.code});
  if(!resource?.storage_key)return NextResponse.json({error:'Not found'},{status:404});
  try{
    const requested=req.headers.get('range');
    const metadata=requested?await headR2Object(resource.storage_key):null;
    if(requested&&!metadata)return NextResponse.json({error:'Not found'},{status:404});
    const range=requested?parsePdfRange(requested,metadata!.size):null;
    if(requested&&!range)return new Response(null,{status:416,headers:{'Content-Range':`bytes */${metadata!.size}`,'Cache-Control':'private, no-store'}});
    const object=await getR2Object(resource.storage_key,range?{offset:range.start,length:range.end-range.start+1}:undefined);
    if(!object)return NextResponse.json({error:'Not found'},{status:404});
    const headers=new Headers({'Content-Type':'application/pdf','Content-Disposition':'inline; filename="cbc-preview.pdf"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Accept-Ranges':'bytes'});
    if(range){headers.set('Content-Range',`bytes ${range.start}-${range.end}/${metadata!.size}`);headers.set('Content-Length',String(range.end-range.start+1));}
    else if(Number(object.size)>0)headers.set('Content-Length',String(object.size));
    return new Response(object.body,{status:range?206:200,headers});
  }catch(cause){
    console.error('CBC Student PDF streaming failed',{resourceId:id,message:cause instanceof Error?cause.message:'Unknown'});
    return NextResponse.json({error:'تعذّر تحميل الملف حاليًا'},{status:502});
  }
}
