import {NextResponse} from 'next/server';
import {currentAdmin,canPreviewTeamPdf} from '../../../../../../lib/auth';
import {supabaseAdmin} from '../../../../../../lib/supabase';
import {getR2Object,headR2Object} from '../../../../../../lib/r2';
import {parsePdfRange} from '../../../../../../lib/pdf-range';
export const runtime='nodejs';
export async function GET(req:Request,{params}:{params:Promise<{id:string}>}){
 const admin=await currentAdmin();if(!canPreviewTeamPdf(admin))return NextResponse.json({error:'Forbidden'},{status:403});
 const {id}=await params;
 const {data:r}=await supabaseAdmin().from('resources').select('storage_key,original_filename,courses!inner(published,archived_at)').eq('id',id).eq('published',true).is('archived_at',null).eq('courses.published',true).is('courses.archived_at',null).maybeSingle();
 if(!r?.storage_key)return NextResponse.json({error:'Not found'},{status:404});
 try{
  const requested=req.headers.get('range');
  const metadata=requested?await headR2Object(r.storage_key):null;
  if(requested&&!metadata)return NextResponse.json({error:'Not found'},{status:404});
  const bytes=requested?parsePdfRange(requested,metadata!.size):null;
  if(requested&&!bytes)return new Response(null,{status:416,headers:{'Content-Range':`bytes */${metadata!.size}`,'Cache-Control':'private, no-store'}});
  const object=await getR2Object(r.storage_key,bytes?{offset:bytes.start,length:bytes.end-bytes.start+1}:undefined);
  if(!object)return NextResponse.json({error:'Not found'},{status:404});
  const headers=new Headers({'Content-Type':'application/pdf','Content-Disposition':'inline; filename="cbc-preview.pdf"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Accept-Ranges':'bytes'});
  if(bytes){headers.set('Content-Range',`bytes ${bytes.start}-${bytes.end}/${metadata!.size}`);headers.set('Content-Length',String(bytes.end-bytes.start+1));}
  else if(Number(object.size)>0)headers.set('Content-Length',String(object.size));
  return new Response(object.body,{status:bytes?206:200,headers});
 }catch(error){console.error('CBC Team PDF streaming failed',{resourceId:id,message:error instanceof Error?error.message:'Unknown'});return NextResponse.json({error:'تعذّر تحميل الملف حاليًا'},{status:502});}
}
