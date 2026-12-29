import {NextResponse} from 'next/server';
import {currentStudent} from '../../../../lib/student-auth';
import {supabaseAdmin} from '../../../../lib/supabase';
import {consumeRateLimit} from '../../../../lib/security-rate-limit';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function GET(req:Request){
 const student=await currentStudent();if(!student)return NextResponse.json({error:'Unauthorized'},{status:401});
 const url=new URL(req.url),type=url.searchParams.get('type'),id=url.searchParams.get('id');
 if(!id||!uuid.test(id)||!['course','topic','material','creator'].includes(type||''))return NextResponse.json({error:'Invalid result'},{status:400});
 const sb=supabaseAdmin();let destination:string|null=null;
 if(type==='course'){const {data:c}=await sb.from('courses').select('slug').eq('id',id).eq('published',true).is('archived_at',null).maybeSingle();if(c)destination=`/course/${c.slug}`}
 if(type==='material'){const {data:r}=await sb.from('resources').select('id,courses!inner(published,archived_at)').eq('id',id).eq('published',true).is('archived_at',null).eq('courses.published',true).is('courses.archived_at',null).maybeSingle();if(r)destination=`/resource/${id}`}
 if(type==='topic'){const {data:t}=await sb.from('course_topics').select('id,courses!inner(slug,published,archived_at)').eq('id',id).eq('active',true).eq('courses.published',true).is('courses.archived_at',null).maybeSingle();if(t)destination=`/course/${(t.courses as any)?.slug}/topic/${id}`}
 if(type==='creator'){const {data:r}=await sb.from('resources').select('id').eq('contributor_member_id',id).eq('published',true).is('archived_at',null).limit(1).maybeSingle();if(r)destination=`/contributor/${id}`}
 if(!destination)return NextResponse.json({error:'Not found'},{status:404});
 const rate=await consumeRateLimit('cbc-search-click',[student.student.id],300,3600);if(rate.allowed)await sb.from('search_events').insert({kind:'click',result_type:type,result_id:id});
 return NextResponse.redirect(new URL(destination,req.url));
}
