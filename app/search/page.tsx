import StudentFrame from '../../components/StudentFrame';
import SearchBox from '../../components/SearchBox';
import SearchFilters from '../../components/SearchFilters';
import CourseIcon from '../../components/CourseIcon';
import ResourceCard from '../../components/ResourceCard';
import Icon from '../../components/Icon';
import StudentPageIntro from '../../components/StudentPageIntro';
import {requireStudent,unreadNotifications} from '../../lib/student-page';
import {supabaseAdmin} from '../../lib/supabase';
import {searchCBC,normalizeSearchQuery} from '../../lib/search';
import {consumeRateLimit} from '../../lib/security-rate-limit';
export const dynamic='force-dynamic';
type Params={q?:string;course?:string;type?:string;topic?:string;creator?:string;year?:string};
export default async function SearchPage({searchParams}:{searchParams:Promise<Params>}){
 const session=await requireStudent(),sp=await searchParams,q=normalizeSearchQuery(sp.q||'');
 const sb=supabaseAdmin(),unread=await unreadNotifications(session.student.id);
 const filters={course:sp.course,type:sp.type,topic:sp.topic,creator:sp.creator,year:sp.year};
 const hasFilters=Object.values(filters).some(Boolean);let result:Awaited<ReturnType<typeof searchCBC>>={courses:[],topics:[],materials:[],creators:[],fuzzy:false};let error=false;
 if(q||hasFilters){try{const rate=await consumeRateLimit('cbc-search',[session.student.id],120,3600);if(!rate.allowed){error=true}else{result=await searchCBC(q,filters);const telemetry=await sb.from('search_events').insert({kind:'query',query:q||null,result_count:result.courses.length+result.topics.length+result.materials.length+result.creators.length,filters:Object.fromEntries(Object.entries(filters).filter(([,v])=>v))});if(telemetry.error)console.error('CBC search telemetry insert failed',{code:telemetry.error.code,message:telemetry.error.message})}}catch(e){console.error('CBC search failed',e instanceof Error?e.message:'Unknown');error=true}}
 const [{data:available},{data:creatorRows}]=await Promise.all([sb.from('courses').select('id,name').eq('published',true).is('archived_at',null).order('name').limit(100),sb.from('resources').select('contributor_member_id,contributor_name').eq('published',true).is('archived_at',null).not('contributor_member_id','is',null).limit(1000)]);
 const creators=Array.from(new Map((creatorRows||[]).filter(x=>x.contributor_member_id).map(x=>[x.contributor_member_id,{id:x.contributor_member_id,name:x.contributor_name||'مساهم'}])).values());
 const count=result.courses.length+result.topics.length+result.materials.length+result.creators.length;
 return <StudentFrame student={session.student} unread={unread} active="/search" title="البحث">
  <StudentPageIntro eyebrow="اكتشف محتوى CBC" title="ابحث في المكتبة" description="المساقات والرموز والفصول والملفات والمساهمون في مكان واحد."/>
  <div className="student-search-panel"><SearchBox compact initialQuery={q}/><SearchFilters query={q} filters={filters} courses={available||[]} creators={creators}/></div>
  {!q&&!hasFilters?<div className="empty-state"><Icon name="search" size={38}/><b>ابحث في مكتبة CBC</b><p>ابحث باسم المادة، رقمها، الفصل، الملف أو المساهم.</p></div>:error?<div className="empty-state" role="alert"><b>تعذر البحث الآن</b><p>حاول مرة أخرى بعد قليل.</p></div>:<>
  <p className="search-summary">{q?<>نتائج البحث عن <b>«{q}»</b></>:'نتائج التصفية'} · {count} نتيجة</p>
  {!!result.courses.length&&<section className="search-section"><div className="section-heading"><h2>مواد دراسية</h2><span>{result.courses.length}</span></div><div className="course-list">{result.courses.map((c:any)=><a key={c.id} href={`/api/search/visit?type=course&id=${c.id}`} className="course-row-card"><CourseIcon icon={c.icon_key}/><span><b>{c.name}</b><small>{c.short_description||'عرض المادة'}</small></span><Icon name="chevron" size={18}/></a>)}</div></section>}
  {!!result.topics.length&&<section className="search-section"><div className="section-heading"><h2>فصول ومواضيع</h2><span>{result.topics.length}</span></div><div className="chapter-list">{result.topics.map((t:any)=>{const c:any=Array.isArray(t.courses)?t.courses[0]:t.courses;return <a key={t.id} href={`/api/search/visit?type=topic&id=${t.id}`} className="chapter-card"><span><b>{t.name}</b><small>{c?.name}</small></span><Icon name="chevron" size={18}/></a>})}</div></section>}
  {!!result.creators.length&&<section className="search-section"><div className="section-heading"><h2>مساهمون</h2><span>{result.creators.length}</span></div><div className="course-list">{result.creators.map(c=><a href={`/api/search/visit?type=creator&id=${c.id}`} key={c.id} className="course-row-card"><Icon name="user" size={24}/><span><b>{c.name}</b><small>{c.count} ملفات مطابقة</small></span></a>)}</div></section>}
  {!!result.materials.length&&<section className="search-section"><div className="section-heading"><h2>ملفات</h2><span>{result.materials.length}</span></div><div className="resource-list">{result.materials.map((r:any)=><ResourceCard key={r.id} r={r} showCourse searchTracking/>)}</div></section>}
  {!count&&<div className="empty-state"><Icon name="search" size={40}/><b>لا توجد نتائج</b><p>جرّب اسمًا أقصر، رقم المساق، أو أزل بعض عوامل التصفية.</p></div>}</>}
 </StudentFrame>;
}
