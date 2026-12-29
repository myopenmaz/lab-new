import {NextResponse} from 'next/server';
import {currentStudent} from '../../../../lib/student-auth';
import {supabaseAdmin} from '../../../../lib/supabase';
import {consumeRateLimit} from '../../../../lib/security-rate-limit';
import {getSearchSuggestions,normalizeSearchQuery} from '../../../../lib/search';

export async function GET(req:Request){
  const student=await currentStudent();
  if(!student)return NextResponse.json({error:'Unauthorized'},{status:401});

  const q=normalizeSearchQuery(new URL(req.url).searchParams.get('q')||'');
  if(q.length<2)return NextResponse.json({suggestions:[]});

  const rate=await consumeRateLimit('cbc-search-suggest',[student.student.id],600,3600);
  if(!rate.allowed)return NextResponse.json({suggestions:[]},{status:429});

  const sb=supabaseAdmin();
  const rows=await getSearchSuggestions(q,8,sb);
  const courseIds=rows.filter(x=>x.result_type==='course').map(x=>x.result_id);
  const topicIds=rows.filter(x=>x.result_type==='topic').map(x=>x.result_id);

  const [coursesR,topicsR]=await Promise.all([
    courseIds.length?sb.from('courses').select('id,slug').in('id',courseIds):Promise.resolve({data:[]}),
    topicIds.length?sb.from('course_topics').select('id,courses!inner(slug,published,archived_at)').in('id',topicIds).eq('courses.published',true).is('courses.archived_at',null):Promise.resolve({data:[]})
  ]);

  const courseSlug=new Map((coursesR.data||[]).map((x:any)=>[x.id,x.slug]));
  const topicSlug=new Map((topicsR.data||[]).map((x:any)=>[x.id,(Array.isArray(x.courses)?x.courses[0]:x.courses)?.slug]));

  const suggestions=rows.map(x=>{
    let href='/search?q='+encodeURIComponent(x.label);
    if(x.result_type==='course'&&courseSlug.get(x.result_id))href=`/course/${courseSlug.get(x.result_id)}`;
    if(x.result_type==='topic'&&topicSlug.get(x.result_id))href=`/course/${topicSlug.get(x.result_id)}/topic/${x.result_id}`;
    if(x.result_type==='material')href=`/resource/${x.result_id}`;
    if(x.result_type==='creator')href=`/contributor/${x.result_id}`;
    return {type:x.result_type,id:x.result_id,label:x.label,secondary:x.secondary,href,score:x.score};
  });
  return NextResponse.json({suggestions},{headers:{'Cache-Control':'private, max-age=15'}});
}
