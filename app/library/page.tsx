import Link from 'next/link';
import StudentFrame from '../../components/StudentFrame';
import CourseIcon from '../../components/CourseIcon';
import ResourceCard from '../../components/ResourceCard';
import StudentSocialLinks from '../../components/StudentSocialLinks';
import Icon from '../../components/Icon';
import {requireStudent,unreadNotifications} from '../../lib/student-page';
import {supabaseAdmin} from '../../lib/supabase';
import {getSiteSettings} from '../../lib/site';
import {recommendationBundle} from '../../lib/recommendations';

export const dynamic='force-dynamic';

export default async function LibraryPage(){
  const session=await requireStudent();
  const sb=supabaseAdmin();
  const [settings,unread,coursesResult,latestResult,followResult,savedResult,recs]=await Promise.all([
    getSiteSettings(),
    unreadNotifications(session.student.id),
    sb.from('courses').select('id,slug,name,short_description,icon_key,category').eq('published',true).is('archived_at',null).order('sort_order').limit(12),
    sb.from('resources').select('id,course_id,type,chapter,original_filename,contributor_name,created_at,courses(name,published,archived_at)').eq('published',true).is('archived_at',null).order('created_at',{ascending:false}).limit(12),
    sb.from('student_course_follows').select('course_id,courses(id,name,slug,icon_key,published,archived_at)').eq('student_id',session.student.id).order('followed_at',{ascending:false}).limit(4),
    sb.from('student_favorites').select('id',{count:'exact',head:true}).eq('student_id',session.student.id),
    recommendationBundle(session.student.id)
  ]);
  if(coursesResult.error)console.error('CBC Student home courses failed',{code:coursesResult.error.code});
  if(latestResult.error)console.error('CBC Student home materials failed',{code:latestResult.error.code});
  const courses=coursesResult.data||[];
  const latest=(latestResult.data||[]).filter((row:any)=>{
    const course=Array.isArray(row.courses)?row.courses[0]:row.courses;
    return course?.published&&!course.archived_at;
  }).slice(0,5);
  const followed=(followResult.data||[]).map((row:any)=>Array.isArray(row.courses)?row.courses[0]:row.courses).filter((course:any)=>course?.published&&!course.archived_at);
  return <StudentFrame student={session.student} unread={unread} active="/library">
    <div className="student-library-hub">
      <div className="student-library-primary">
        <section className="student-library-hero" aria-labelledby="student-welcome">
          <div className="student-library-hero-copy"><span className="student-eyebrow">CODE BLUE CREW · NURSING LIBRARY</span>
            <h1 id="student-welcome">مرحبًا {session.student.name?.split(' ')[0]||'بك'}،<br/><span>مكتبتك الأكاديمية تبدأ هنا.</span></h1>
            <p>{settings.hero_subtitle||'استكشف المساقات، اعثر على الملف المناسب، وواصل التعلّم.'}</p>
            <div className="student-hero-actions"><Link href="/courses" className="student-action-primary"><Icon name="book" size={19}/>استكشف المساقات</Link><Link href="/search" className="student-action-secondary"><Icon name="search" size={18}/>ابحث عن ملف</Link></div>
          </div><div className="student-hero-visual" aria-hidden="true"><div className="student-hero-orbit"><Icon name="book" size={46}/><span>تعلم · شارك · تطور</span></div></div>
        </section>
        <StudentSocialLinks settings={settings}/>
        <nav className="student-hub-shortcuts" aria-label="وصول سريع">
          <Link href="/courses"><span><Icon name="book" size={22}/></span><b>المساقات</b><small>تصفح المكتبة</small></Link>
          <Link href="/my-library?tab=saved"><span><Icon name="bookmark" size={22}/></span><b>ملفاتي المحفوظة</b><small>تابع القراءة</small></Link>
          <Link href="/training"><span><Icon name="cap" size={22}/></span><b>الدورات التدريبية</b><small>فرص إضافية</small></Link>
        </nav>
        <section className="student-surface student-course-section">
          <div className="section-heading"><div><span className="student-eyebrow">اكتشف</span><h2>المساقات الدراسية</h2><p>ابدأ من المساق، ثم اختر الفصل ونوع المحتوى.</p></div><Link href="/courses">جميع المساقات <Icon name="arrow" size={16}/></Link></div>
          <div className="student-course-showcase">{courses.slice(0,6).map((course:any)=><Link href={`/course/${course.slug}`} key={course.id} className="student-course-tile"><CourseIcon icon={course.icon_key}/><b>{course.name}</b><small>{course.short_description||'الملفات والفصول'}</small><span className="student-course-tile-arrow"><Icon name="arrow" size={16}/></span></Link>)}
            {!courses.length&&<div className="empty-state"><Icon name="book" size={30}/><b>لا توجد مساقات منشورة بعد</b><p>ستظهر هنا فور توفرها.</p></div>}</div>
        </section>
        <section className="student-surface" id="latest"><div className="section-heading"><div><span className="student-eyebrow">أضيف حديثًا</span><h2>أحدث الملفات</h2></div><Link href="/search">تصفح الملفات <Icon name="arrow" size={16}/></Link></div>
          <div className="resource-list">{latest.map((resource:any)=><ResourceCard key={resource.id} r={resource} showCourse/>)}{!latest.length&&<div className="empty-state"><Icon name="file" size={30}/><b>لا توجد ملفات منشورة بعد</b><p>تصفح المساقات للعثور على المحتوى عند إضافته.</p></div>}</div>
        </section>
        {recs.newInFollowed.length>0&&<section className="student-surface"><div className="section-heading"><div><span className="student-eyebrow">لمتابعاتك</span><h2>جديد في مساقاتك</h2></div><Link href="/my-library">مكتبتي</Link></div><div className="resource-list">{recs.newInFollowed.slice(0,3).map((resource:any)=><ResourceCard key={resource.id} r={resource} showCourse/>)}</div></section>}
        {recs.recommended.length>0&&<section className="student-surface"><div className="section-heading"><div><span className="student-eyebrow">اكتشف أكثر</span><h2>قد يهمك</h2></div></div><div className="resource-list">{recs.recommended.slice(0,3).map((resource:any)=><ResourceCard key={resource.id} r={resource} showCourse/>)}</div></section>}
      </div>
      <aside className="student-library-aside" aria-label="مكتبتي وتحديثاتي">
        <section className="student-surface student-personal-panel"><span className="student-eyebrow">مساحتي</span><h2>مكتبتي</h2><p>مساقات تتابعها وملفات حفظتها لتعود إليها بسهولة.</p>
          <div className="student-personal-counts"><Link href="/my-library"><b>{followed.length}</b><span>مساقات حديثة</span></Link><Link href="/my-library?tab=saved"><b>{savedResult.count||0}</b><span>ملفات محفوظة</span></Link></div>
          <Link className="student-aside-link" href="/my-library">افتح مكتبتي <Icon name="arrow" size={16}/></Link>
        </section>
        <section className="student-surface student-followed-panel"><div className="section-heading"><h2>مساقات أتابعها</h2><Link href="/my-library">عرض الكل</Link></div>
          <div className="student-followed-list">{followed.map((course:any)=><Link key={course.id} href={`/course/${course.slug}`}><CourseIcon icon={course.icon_key}/><b>{course.name}</b><Icon name="chevron" size={16}/></Link>)}{!followed.length&&<p>تابع مساقًا لتظهر تحديثاته هنا. <Link href="/courses">استكشف المساقات</Link></p>}</div>
        </section>
        {unread>0&&<Link href="/my-library?tab=notifications" className="student-unread-callout"><Icon name="bell" size={20}/><span>لديك {unread} إشعار جديد</span><Icon name="arrow" size={16}/></Link>}
      </aside>
    </div>
  </StudentFrame>;
}
