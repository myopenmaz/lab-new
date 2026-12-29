import {NextResponse} from 'next/server';
import {supabaseAdmin} from '../../../../../lib/supabase';
import {currentStudent,logStudentActivity} from '../../../../../lib/student-auth';
import {currentAdmin,canPreviewTeamPdf} from '../../../../../lib/auth';
import {getR2Object} from '../../../../../lib/r2';

function safeName(v:string){
 const raw=String(v||'resource.pdf').replace(/[\r\n"\\]/g,'_');
 const ascii=raw.replace(/[^\x20-\x7E]/g,'_').slice(0,160)||'resource.pdf';
 return {raw,ascii:ascii.toLowerCase().endsWith('.pdf')?ascii:`${ascii}.pdf`};
}

export async function GET(_:Request,{params}:{params:Promise<{id:string}>}){
 const admin=await currentAdmin();
 const teamAllowed=canPreviewTeamPdf(admin);
 const student=teamAllowed?null:await currentStudent();
 if(!teamAllowed&&!student)return NextResponse.json({error:'Unauthorized'},{status:401});

 const {id}=await params;
 const sb=supabaseAdmin();
 const {data:resource}=await sb.from('resources')
  .select('*,courses!inner(published,archived_at)')
  .eq('id',id).eq('published',true).is('archived_at',null)
  .eq('courses.published',true).is('courses.archived_at',null).maybeSingle();
 if(!resource||!resource.storage_key)return NextResponse.json({error:'Not found'},{status:404});

 const object=await getR2Object(String(resource.storage_key));
 if(!object)return NextResponse.json({error:'File not found in R2'},{status:404});

 await sb.rpc('increment_resource_download',{p_resource_id:id});
 if(student)await logStudentActivity(student.student.id,'download',id,{filename:resource.original_filename,course_id:resource.course_id});

 const n=safeName(resource.original_filename);
 const headers=new Headers();
 object.writeHttpMetadata?.(headers);
 headers.set('Content-Type','application/pdf');
 headers.set('Content-Disposition',`attachment; filename="${n.ascii}"; filename*=UTF-8''${encodeURIComponent(n.raw)}`);
 headers.set('Cache-Control','private, no-store');
 headers.set('X-Content-Type-Options','nosniff');
 return new Response(object.body,{headers});
}
