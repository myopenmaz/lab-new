import Link from 'next/link';
import {notFound} from 'next/navigation';
import StudentFrame from '../../../components/StudentFrame';
import ResourceCard from '../../../components/ResourceCard';
import Icon from '../../../components/Icon';
import {RESOURCE_TYPE_LABELS} from '../../../lib/constants';
import {requireStudent,unreadNotifications} from '../../../lib/student-page';
import {supabaseAdmin} from '../../../lib/supabase';

export const dynamic='force-dynamic';

type Filter='all'|'summary'|'transcript'|'questions'|'slides'|'notes'|'references';

const filterLabel=(type:Filter)=>type==='all'?'الكل':type==='questions'?'الأسئلة':RESOURCE_TYPE_LABELS[type]||type;

export default async function ContributorPage({params,searchParams}:{params:Promise<{id:string}>,searchParams:Promise<{type?:string}>}){
  const {id}=await params;
  const sp=await searchParams;
  const valid:Filter[]=['all','summary','transcript','questions','slides','notes','references'];
  const requested=String(sp.type||'all') as Filter;
  const filter:Filter=valid.includes(requested)?requested:'all';
  const s=await requireStudent();
  const sb=supabaseAdmin();

  const [unread,memberR,resourcesR,videosR]=await Promise.all([
    unreadNotifications(s.student.id),
    sb.from('admin_users').select('id,display_name,username,member_code,active,archived_at').eq('id',id).maybeSingle(),
    sb.from('resources').select('id,course_id,type,chapter,original_filename,contributor_name,created_at,download_count,courses(name,slug)').eq('contributor_member_id',id).eq('published',true).is('archived_at',null).order('created_at',{ascending:false}).limit(500),
    sb.from('videos').select('id,course_id,title,topic,youtube_url,contributor_name,created_at,courses(name,slug)').eq('contributor_member_id',id).eq('published',true).is('archived_at',null).order('created_at',{ascending:false}).limit(200)
  ]);

  const member:any=memberR.data;
  if(!member) return notFound();
  const allResources:any[]=resourcesR.data||[];
  const videos:any[]=videosR.data||[];
  const ids=allResources.map(r=>r.id);
  const ratingsR=ids.length?await sb.from('resource_ratings').select('resource_id,rating').in('resource_id',ids).limit(5000):{data:[],error:null};
  const ratings=new Map<string,{sum:number,count:number}>();
  for(const row of ratingsR.data||[]){const item=ratings.get(row.resource_id)||{sum:0,count:0};item.sum+=Number(row.rating);item.count++;ratings.set(row.resource_id,item)}
  const withRatings=allResources.map(r=>{const item=ratings.get(r.id);return {...r,average_rating:item?item.sum/item.count:0,rating_count:item?.count||0}});
  const filtered=withRatings.filter(r=>filter==='all'?true:filter==='questions'?['previous_years','suggested'].includes(r.type):r.type===filter);

  const typeCount=(type:Filter)=>withRatings.filter(r=>type==='all'?true:type==='questions'?['previous_years','suggested'].includes(r.type):r.type===type).length;
  const courseMap=new Map<string,{id:string,name:string,slug:string,count:number,types:Set<string>}>();
  for(const item of [...allResources,...videos]){
    const course:any=Array.isArray(item.courses)?item.courses[0]:item.courses;
    if(!course) continue;
    const key=String(item.course_id||course.slug||course.name);
    const existing=courseMap.get(key)||{id:key,name:course.name,slug:course.slug,count:0,types:new Set<string>()};
    existing.count++;
    existing.types.add(item.youtube_url?'video':item.type);
    courseMap.set(key,existing);
  }
  const courses=[...courseMap.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'ar'));
  const displayName=member.display_name||member.username||'مساهم في Code Blue Crew';
  const initials=String(displayName).trim().split(/\s+/).slice(0,2).map((x:string)=>x[0]).join('').toUpperCase();
  const filters:Filter[]=['all','summary','transcript','questions','slides','notes','references'];

  return <StudentFrame student={s.student} unread={unread} active="/courses" title="صفحة المساهم">
    <section className="contributor-hero">
      <Link href="/courses" className="back-link contributor-back"><Icon name="arrow" size={18}/>العودة إلى المواد</Link>
      <div className="contributor-avatar">{initials}</div>
      <h1>{displayName}</h1>
      <p>مساهم في مكتبة Code Blue Crew الأكاديمية</p>
      {member.member_code&&<small>{member.member_code}</small>}
    </section>

    <section className="contributor-stats">
      <div><b>{allResources.length}</b><span>ملفًا</span></div>
      <div><b>{videos.length}</b><span>مقطع فيديو</span></div>
      <div><b>{courses.length}</b><span>مادة</span></div>
    </section>

    <section className="contributor-courses">
      <div className="section-heading"><div><h2>المواد التي ساهم فيها</h2><p className="contributor-helper">يمكنك فتح أي مادة أو استعراض ملفات هذا المساهم أدناه.</p></div></div>
      <div className="contributor-course-grid">
        {courses.map(course=><Link key={course.id} href={`/course/${course.slug}`} className="contributor-course-card"><div><b>{course.name}</b><small>{course.count} مساهمة</small></div><span>{[...course.types].map(t=>t==='video'?'فيديو':t==='previous_years'||t==='suggested'?'أسئلة':RESOURCE_TYPE_LABELS[t]||t).filter((v,i,a)=>a.indexOf(v)===i).slice(0,3).join(' · ')}</span><Icon name="chevron" size={18}/></Link>)}
        {!courses.length&&<div className="empty-state"><Icon name="book" size={36}/><b>لا توجد مساهمات منشورة لهذا العضو حاليًا</b></div>}
      </div>
    </section>

    <section className="contributor-files">
      <div className="section-heading"><div><h2>ملفات المساهم</h2><p className="contributor-helper">اختر نوع المحتوى للوصول إلى الملفات التي تفضلها.</p></div></div>
      <div className="filter-chips scroll contributor-filters">{filters.map(item=><Link key={item} className={filter===item?'active':''} href={`/contributor/${id}${item==='all'?'':`?type=${item}`}`}>{filterLabel(item)} <small>{typeCount(item)}</small></Link>)}</div>
      <div className="resource-list spaced">{filtered.map(r=><ResourceCard key={r.id} r={r} showCourse/>)}{!filtered.length&&<div className="empty-state"><Icon name="file" size={36}/><b>لا توجد ملفات منشورة ضمن هذا التصنيف</b><p>اختر تصنيفًا آخر للاطلاع على بقية مساهمات العضو.</p></div>}</div>
    </section>

    {videos.length>0&&<section className="video-section contributor-videos"><h2>مقاطع الفيديو</h2><div className="video-list">{videos.map(v=>{const course:any=Array.isArray(v.courses)?v.courses[0]:v.courses;return <a key={v.id} href={v.youtube_url} target="_blank" rel="noreferrer" className="video-card"><span className="video-play">▶</span><div><b>{v.title}</b><small>{course?.name||'محتوى تعليمي'}{v.topic?` · ${v.topic}`:''}</small></div><Icon name="chevron" size={18}/></a>})}</div></section>}
  </StudentFrame>;
}
