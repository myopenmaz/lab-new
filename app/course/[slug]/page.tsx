import Link from 'next/link';
import {notFound} from 'next/navigation';
import StudentFrame from '../../../components/StudentFrame';
import FollowButton from '../../../components/FollowButton';
import CourseIcon from '../../../components/CourseIcon';
import Icon from '../../../components/Icon';
import {RESOURCE_TYPE_LABELS} from '../../../lib/constants';
import {requireStudent,unreadNotifications} from '../../../lib/student-page';
import {supabaseAdmin} from '../../../lib/supabase';

export const dynamic='force-dynamic';
const types=['summary','transcript','questions','slides','notes','references'];

export default async function CoursePage({params}:{params:Promise<{slug:string}>}){
  const {slug}=await params;
  const session=await requireStudent();
  const sb=supabaseAdmin();
  const {data:course}=await sb.from('courses').select('*').eq('slug',slug).eq('published',true).is('archived_at',null).maybeSingle();
  if(!course)return notFound();
  const [unread,topicsResult,resourcesResult,videosResult,followResult]=await Promise.all([
    unreadNotifications(session.student.id),
    sb.from('course_topics').select('*').eq('course_id',course.id).eq('active',true).order('sort_order').order('name').limit(300),
    sb.from('resources').select('id,chapter,type').eq('course_id',course.id).eq('published',true).is('archived_at',null).limit(2000),
    sb.from('videos').select('id,topic,title,youtube_url,contributor_name').eq('course_id',course.id).eq('published',true).is('archived_at',null).limit(300),
    sb.from('student_course_follows').select('id').eq('student_id',session.student.id).eq('course_id',course.id).maybeSingle()
  ]);
  const seenAt=new Date().toISOString();
  await Promise.all([
    sb.from('student_course_follows').update({last_seen_at:seenAt}).eq('student_id',session.student.id).eq('course_id',course.id),
    sb.from('student_notifications').update({read_at:seenAt}).eq('student_id',session.student.id).eq('course_id',course.id).is('read_at',null)
  ]);
  const resources=resourcesResult.data||[];
  const topics=topicsResult.data||[];
  return <StudentFrame student={session.student} unread={unread} active="/courses">
    <nav className="student-breadcrumb" aria-label="المسار"><Link href="/courses">المساقات</Link><Icon name="chevron" size={15}/><span>{course.name}</span></nav>
    <section className="course-hero"><div className="course-hero-top"><CourseIcon icon={course.icon_key}/><span>{resources.length} ملف · {topics.length} فصل</span></div>
      <h1>{course.name}</h1><p>{course.description||course.short_description||'ملفات وفصول ومصادر منظّمة لهذا المساق.'}</p><FollowButton courseId={course.id} initial={!!followResult.data}/></section>
    <div className="student-course-layout"><section className="student-surface"><div className="section-heading"><div><span className="student-eyebrow">ابدأ من هنا</span><h2>الفصول والمواضيع</h2></div></div>
      <div className="chapter-list">{topics.map((topic:any,index:number)=>{
        const count=resources.filter(resource=>String(resource.chapter||'').trim().toLocaleLowerCase()===String(topic.name).trim().toLocaleLowerCase()).length;
        return <Link key={topic.id} href={`/course/${course.slug}/topic/${topic.id}`} className="chapter-card"><span><b>{topic.name}</b><small>الفصل {index+1}</small></span><em>{count} ملف</em><Icon name="chevron" size={18}/></Link>;
      })}{!topics.length&&<div className="empty-state">لم تُضف فصول إلى المساق بعد. <Link href={`/course/${course.slug}/topic/all`}>عرض جميع الملفات</Link></div>}</div>
    </section><aside className="student-surface student-course-types"><div className="section-heading"><h2>أنواع المحتوى</h2></div>
      {types.map(type=>{const count=resources.filter(resource=>type==='questions'?['previous_years','suggested'].includes(resource.type):resource.type===type).length;
        return <Link href={`/course/${course.slug}/topic/all?type=${type}`} key={type}><Icon name={type==='questions'?'help':'file'} size={18}/><span>{type==='questions'?'أسئلة':RESOURCE_TYPE_LABELS[type]||type}</span><b>{count}</b></Link>;
      })}<Link href={`/course/${course.slug}/topic/all`}><Icon name="grid" size={18}/><span>جميع الملفات</span><b>{resources.length}</b></Link>
    </aside></div>
    {(videosResult.data||[]).length>0&&<section id="videos" className="student-surface video-section"><div className="section-heading"><h2>مقاطع فيديو تعليمية</h2></div><div className="video-list">{videosResult.data!.map(video=><a key={video.id} href={video.youtube_url} target="_blank" rel="noreferrer" className="video-card"><span className="video-play"><Icon name="play" size={21}/></span><div><b>{video.title}</b><small>{video.topic||'فيديو تعليمي'}{video.contributor_name?` · ${video.contributor_name}`:''}</small></div><Icon name="chevron" size={18}/></a>)}</div></section>}
  </StudentFrame>;
}
