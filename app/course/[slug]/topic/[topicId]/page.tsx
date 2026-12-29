import Link from 'next/link';
import {notFound} from 'next/navigation';
import StudentFrame from '../../../../../components/StudentFrame';
import ResourceCard from '../../../../../components/ResourceCard';
import Icon from '../../../../../components/Icon';
import {RESOURCE_TYPE_LABELS} from '../../../../../lib/constants';
import {requireStudent,unreadNotifications} from '../../../../../lib/student-page';
import {supabaseAdmin} from '../../../../../lib/supabase';

export const dynamic='force-dynamic';
const types=['all','summary','transcript','questions','slides','notes','references'];

export default async function TopicPage({params,searchParams}:{params:Promise<{slug:string;topicId:string}>;searchParams:Promise<{type?:string}>}){
  const {slug,topicId}=await params;
  const {type:requested}=await searchParams;
  const type=types.includes(String(requested))?String(requested):'all';
  const session=await requireStudent();
  const sb=supabaseAdmin();
  const {data:course}=await sb.from('courses').select('*').eq('slug',slug).eq('published',true).is('archived_at',null).maybeSingle();
  if(!course)return notFound();
  let topic:any=null;
  if(topicId!=='all'){
    const {data}=await sb.from('course_topics').select('*').eq('id',topicId).eq('course_id',course.id).eq('active',true).maybeSingle();
    topic=data;
    if(!topic)return notFound();
  }
  let query=sb.from('resources').select('id,course_id,type,chapter,original_filename,contributor_name,created_at,download_count,courses(name)').eq('course_id',course.id).eq('published',true).is('archived_at',null).order('created_at',{ascending:false}).limit(750);
  if(topic)query=query.ilike('chapter',topic.name);
  if(type==='questions')query=query.in('type',['previous_years','suggested']);
  else if(type!=='all')query=query.eq('type',type);
  const [unread,resourcesResult]=await Promise.all([
    unreadNotifications(session.student.id),query
  ]);
  const rows=resourcesResult.data||[];
  const ids=rows.map((resource:any)=>resource.id);
  const ratingsResult=ids.length
    ?await sb.from('resource_ratings').select('resource_id,rating').in('resource_id',ids).limit(5000)
    :{data:[],error:null};
  const ratings=new Map<string,{sum:number;count:number}>();
  for(const rating of ratingsResult.data||[]){const current=ratings.get(rating.resource_id)||{sum:0,count:0};current.sum+=Number(rating.rating);current.count++;ratings.set(rating.resource_id,current);}
  const resources=rows.map((resource:any)=>{
    const rating=ratings.get(resource.id);return {...resource,average_rating:rating?rating.sum/rating.count:0,rating_count:rating?.count||0};
  });
  return <StudentFrame student={session.student} unread={unread} active="/courses" title={topic?topic.name:course.name}>
    <nav className="student-breadcrumb" aria-label="المسار"><Link href="/courses">المساقات</Link><Icon name="chevron" size={15}/><Link href={`/course/${slug}`}>{course.name}</Link><Icon name="chevron" size={15}/><span>{topic?topic.name:'جميع الملفات'}</span></nav>
    <div className="student-page-intro"><div><span className="student-eyebrow">{course.name}</span><h1>{topic?topic.name:'جميع ملفات المساق'}</h1><p>{resources.length} ملف ضمن هذا العرض. اختر النوع للوصول إلى ما تحتاجه.</p></div></div>
    <nav className="filter-chips scroll" aria-label="أنواع الملفات">{types.map(item=><Link key={item} className={type===item?'active':''} aria-current={type===item?'page':undefined} href={`/course/${slug}/topic/${topicId}${item==='all'?'':`?type=${item}`}`}>{item==='all'?'الكل':item==='questions'?'أسئلة':RESOURCE_TYPE_LABELS[item]||item}</Link>)}</nav>
    {resourcesResult.error?<div className="empty-state" role="alert"><b>تعذّر تحميل الملفات</b><Link href={`/course/${slug}/topic/${topicId}`}>إعادة المحاولة</Link></div>:
      <section className="student-surface"><div className="resource-list">{resources.map((resource:any)=><ResourceCard key={resource.id} r={resource}/>)}{!resources.length&&<div className="empty-state"><Icon name="file" size={34}/><b>لا توجد ملفات ضمن هذا التصنيف حاليًا</b><p>يمكنك اختيار نوع آخر أو الرجوع إلى المساق.</p></div>}</div></section>}
  </StudentFrame>;
}
