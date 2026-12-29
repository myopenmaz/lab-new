import Link from 'next/link';
import StudentFrame from '../../components/StudentFrame';
import StudentPageIntro from '../../components/StudentPageIntro';
import CourseIcon from '../../components/CourseIcon';
import Icon from '../../components/Icon';
import {requireStudent,unreadNotifications} from '../../lib/student-page';
import {supabaseAdmin} from '../../lib/supabase';

export const dynamic='force-dynamic';
const categories=[{key:'all',label:'كل المساقات'},{key:'basic',label:'أساسية'},{key:'clinical',label:'سريرية'},{key:'support',label:'مساندة'}];

export default async function CoursesPage({searchParams}:{searchParams:Promise<{q?:string;category?:string}>}){
  const session=await requireStudent();
  const params=await searchParams;
  const query=String(params.q||'').trim().toLocaleLowerCase();
  const category=categories.some(item=>item.key===params.category)?params.category||'all':'all';
  const sb=supabaseAdmin();
  const [unread,coursesResult,resourcesResult,followsResult,notificationsResult]=await Promise.all([
    unreadNotifications(session.student.id),
    sb.from('courses').select('*').eq('published',true).is('archived_at',null).order('sort_order').order('name').limit(200),
    sb.from('resources').select('course_id').eq('published',true).is('archived_at',null).limit(5000),
    sb.from('student_course_follows').select('course_id').eq('student_id',session.student.id).limit(500),
    sb.from('student_notifications').select('course_id').eq('student_id',session.student.id).is('read_at',null).limit(1000)
  ]);
  if(coursesResult.error)console.error('CBC Student courses failed',{code:coursesResult.error.code});
  const counts=new Map<string,number>();
  for(const resource of resourcesResult.data||[])counts.set(resource.course_id,(counts.get(resource.course_id)||0)+1);
  const followed=new Set((followsResult.data||[]).map(item=>item.course_id));
  const withUpdates=new Set((notificationsResult.data||[]).map(item=>item.course_id).filter(Boolean));
  const courses=(coursesResult.data||[]).filter(course=>(!query||`${course.name} ${course.description||''}`.toLocaleLowerCase().includes(query))&&(category==='all'||course.category===category));
  return <StudentFrame student={session.student} unread={unread} active="/courses" title="المساقات">
    <StudentPageIntro eyebrow="استكشف المكتبة" title="المساقات الدراسية" description="اختر مساقًا للوصول إلى الفصول والملفات التعليمية المنشورة."><span className="student-intro-count">{courses.length} مساق</span></StudentPageIntro>
    <nav className="filter-chips" aria-label="تصنيفات المساقات">{categories.map(item=><Link key={item.key} href={item.key==='all'?'/courses':`/courses?category=${item.key}`} aria-current={category===item.key?'page':undefined} className={category===item.key?'active':''}>{item.label}</Link>)}</nav>
    {coursesResult.error?<div className="empty-state" role="alert"><b>تعذّر تحميل المساقات</b><p>حاول تحديث الصفحة.</p><Link href="/courses">إعادة المحاولة</Link></div>:
      <div className="course-list">{courses.map(course=><Link key={course.id} href={`/course/${course.slug}`} className="course-row-card"><CourseIcon icon={course.icon_key}/><span><b>{course.name}</b><small>{counts.get(course.id)||0} ملف{course.short_description?` · ${course.short_description}`:''}</small></span>{withUpdates.has(course.id)?<em>جديد</em>:followed.has(course.id)?<em>متابَع</em>:null}<Icon name="chevron" size={18}/></Link>)}
        {!courses.length&&<div className="empty-state"><Icon name="book" size={32}/><b>لا توجد مساقات هنا حاليًا</b><p>جرّب تصنيفًا آخر أو ابحث عن مساق بالاسم أو الرمز.</p><Link href="/search">ابحث في المكتبة</Link></div>}
      </div>}
  </StudentFrame>;
}
