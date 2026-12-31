import Link from 'next/link';
import StudentFrame from '../../components/StudentFrame';
import CourseIcon from '../../components/CourseIcon';
import ResourceCard from '../../components/ResourceCard';
import NotificationList from '../../components/NotificationList';
import MyCourseToggle from '../../components/MyCourseToggle';
import Icon from '../../components/Icon';
import AcademicCurriculumMap from '../../components/AcademicCurriculumMap';
import {requireStudent,unreadNotifications} from '../../lib/student-page';
import {dbAdmin} from '../../lib/db';
import {validateAcademicCatalog} from '../../lib/academic-catalog';
import {safeLoadTimetableStatus} from '../../lib/timetable-store';
import approvedCurriculum from '../../data/aabu_nursing_curriculum_rules_2024_2025.json';
import type {AcademicCourse} from '../../lib/academic-planner';
import styles from './my-library.module.css';

export const dynamic='force-dynamic';

type Tab='courses'|'curriculum'|'saved'|'notifications';

export default async function MyLibraryPage({searchParams}:{searchParams:Promise<{tab?:string}>}){
  const {tab:rawTab}=await searchParams;
  const tab:Tab=rawTab==='curriculum'||rawTab==='saved'||rawTab==='notifications'?rawTab:'courses';
  const s=await requireStudent();
  const sb=dbAdmin();

  const [unread,followCountR,savedCountR]=await Promise.all([
    unreadNotifications(s.student.id),
    sb.from('student_course_follows').select('id',{count:'exact',head:true}).eq('student_id',s.student.id),
    sb.from('student_favorites').select('id',{count:'exact',head:true}).eq('student_id',s.student.id)
  ]);
  const followCount=followCountR.count||0;
  const savedCount=savedCountR.count||0;

  let followsR:any={data:[],error:null};
  let coursesR:any={data:[],error:null};
  let favoritesR:any={data:[],error:null};
  let notificationsR:any={data:[],error:null};
  let ratingsRows:any[]=[];
  let academic:any=null;
  let academicError='';
  let timetable:any=null;

  if(tab==='courses'){
    [followsR,coursesR]=await Promise.all([
      sb.from('student_course_follows').select('course_id,followed_at,courses(*)').eq('student_id',s.student.id).order('followed_at',{ascending:false}),
      sb.from('courses').select('*').eq('published',true).is('archived_at',null).order('sort_order').order('name')
    ]);
  }else if(tab==='curriculum'){
    try{
      const {data:version,error:versionError}=await sb.from('curriculum_versions').select('id').eq('code','aabu-nursing-2024-2025').eq('active',true).single();
      if(versionError||!version)throw versionError||new Error('Active curriculum is unavailable');
      const [coursesResult,enrollmentResult,statesResult]=await Promise.all([
        sb.from('curriculum_courses').select('id,version_id,code,name,credits,category').eq('version_id',version.id).order('code'),
        sb.from('student_curriculum_enrollments').select('version_id,revision,language_track').eq('student_id',s.student.id).maybeSingle(),
        sb.from('student_course_state').select('status,curriculum_courses!inner(id,code,version_id)').eq('student_id',s.student.id).eq('curriculum_courses.version_id',version.id)
      ]);
      if(coursesResult.error||enrollmentResult.error||statesResult.error)throw coursesResult.error||enrollmentResult.error||statesResult.error;
      const ids=(coursesResult.data||[]).map((row:any)=>row.id);
      const relationshipsResult=ids.length?await sb.from('course_relationships').select('course_id,required_course_id,relation,allow_concurrent').in('course_id',ids):{data:[],error:null};
      if(relationshipsResult.error)throw relationshipsResult.error;
      const courseIds=validateAcademicCatalog(coursesResult.data||[],relationshipsResult.data||[],version.id,approvedCurriculum.courses as AcademicCourse[]);
      const enrollment=enrollmentResult.data;
      if(enrollment&&enrollment.version_id!==version.id)throw new Error('Saved curriculum version does not match the active LAB catalog');
      const progress:Record<string,'completed'|'current'>={};
      for(const row of statesResult.data||[]){
        const course=Array.isArray(row.curriculum_courses)?row.curriculum_courses[0]:row.curriculum_courses;
        if(course?.code&&(row.status==='completed'||row.status==='current'))progress[course.code]=row.status;
      }
      academic={versionId:version.id,courseIds,initialProgress:progress,initialTrack:enrollment?.language_track==='german'||enrollment?.language_track==='english'?enrollment.language_track:null,initialRevision:Number(enrollment?.revision)||0};
    }catch(error){
      academicError=error instanceof Error?error.message:'Academic curriculum is unavailable';
      console.error('CBC LAB curriculum integration failed',{message:academicError});
    }
    // Timetable status is independent of curriculum validation: a missing/failed
    // timetable store must not take down the curriculum map or student progress.
    try{ timetable=await safeLoadTimetableStatus(); }catch{ timetable=null; }
  }else if(tab==='saved'){
    favoritesR=await sb.from('student_favorites').select('created_at,resources(*,courses(name))').eq('student_id',s.student.id).order('created_at',{ascending:false}).limit(300);
    const favoriteResources=(favoritesR.data||[]).map((x:any)=>Array.isArray(x.resources)?x.resources[0]:x.resources).filter(Boolean);
    const ids=favoriteResources.map((r:any)=>r.id);
    if(ids.length){
      const ratingsR=await sb.from('resource_ratings').select('resource_id,rating').in('resource_id',ids).limit(5000);
      ratingsRows=ratingsR.data||[];
    }
  }else{
    notificationsR=await sb.from('student_notifications').select('*').eq('student_id',s.student.id).order('created_at',{ascending:false}).limit(100);
  }

  const followedIds=new Set((followsR.data||[]).map((x:any)=>x.course_id));
  const myCourses=(followsR.data||[]).map((x:any)=>Array.isArray(x.courses)?x.courses[0]:x.courses).filter((c:any)=>c&&c.published&&!c.archived_at);
  const allCourses=(coursesR.data||[]).filter((c:any)=>!followedIds.has(c.id));

  const ratings=new Map<string,{sum:number,count:number}>();
  for(const x of ratingsRows){
    const m=ratings.get(x.resource_id)||{sum:0,count:0};
    m.sum+=Number(x.rating);m.count++;ratings.set(x.resource_id,m);
  }
  const saved=(favoritesR.data||[])
    .map((x:any)=>Array.isArray(x.resources)?x.resources[0]:x.resources)
    .filter((r:any)=>r&&r.published&&!r.archived_at)
    .map((r:any)=>{const m=ratings.get(r.id);return {...r,average_rating:m?m.sum/m.count:0,rating_count:m?.count||0}});

  if(followsR.error||favoritesR.error||notificationsR.error)console.error('CBC Student My Library lookup failed',{follows:followsR.error?.code,favorites:favoritesR.error?.code,notifications:notificationsR.error?.code});

  return <StudentFrame student={s.student} unread={unread} active="/my-library" title="مكتبتي">
    <section className={styles.intro}>
      <div>
        <span className="student-eyebrow">مساحتك الشخصية</span><h1>مكتبتي</h1>
        <p>موادك ومحفوظاتك وتحديثات المواد التي اخترتها في مكان واحد.</p>
      </div>
      <span className={styles.summary}><b>{followCount}</b> مواد مختارة</span>
    </section>

    <nav className={styles.tabs} aria-label="أقسام مكتبتي">
      <Link className={tab==='courses'?styles.active:''} aria-current={tab==='courses'?'page':undefined} href="/my-library?tab=courses"><Icon name="book" size={18}/><span>مساقاتي</span></Link>
      <Link className={tab==='curriculum'?styles.active:''} aria-current={tab==='curriculum'?'page':undefined} href="/my-library?tab=curriculum"><Icon name="cap" size={18}/><span>الخطة والجدول</span></Link>
      <Link className={tab==='saved'?styles.active:''} aria-current={tab==='saved'?'page':undefined} href="/my-library?tab=saved"><Icon name="bookmark" size={18}/><span>المحفوظات</span>{savedCount>0&&<em>{savedCount}</em>}</Link>
      <Link className={tab==='notifications'?styles.active:''} aria-current={tab==='notifications'?'page':undefined} href="/my-library?tab=notifications"><Icon name="bell" size={18}/><span>الإشعارات</span>{unread>0&&<em>{unread>99?'99+':unread}</em>}</Link>
    </nav>

    {tab==='courses'&&<>
      <div className="section-heading"><div><h2>المساقات التي أتابعها</h2><p className={styles.helper}>تابع مساقًا لتصلك تحديثاته. المتابعة لا تعني تسجيله ضمن خطة دراسية.</p></div></div>
      <div className={styles.courseGrid}>
        {myCourses.map((c:any)=><article key={c.id} className={styles.courseCard}>
          <Link href={`/course/${c.slug}`} className={styles.courseMain}><CourseIcon icon={c.icon_key}/><span><b>{c.name}</b><small>{c.short_description||'المادة ضمن مكتبتك الشخصية'}</small></span><Icon name="chevron" size={18}/></Link>
          <MyCourseToggle courseId={c.id} initial/>
        </article>)}
        {!myCourses.length&&<div className="empty-state"><Icon name="book" size={40}/><b>لم تختر موادك بعد</b><p>اختر المواد التي تدرسها لتصلك تحديثاتها وتبقى قريبة منك داخل My Library.</p><Link className={styles.emptyAction} href="/courses">استعراض المواد</Link></div>}
      </div>

      <details className={styles.addSection}>
        <summary>إضافة مساقات للمتابعة <Icon name="chevron" size={18}/></summary>
        <p className={styles.helper}>اختر المساقات التي ترغب في متابعة تحديثاتها. <Link href="/courses">عرض كل المساقات</Link></p>
        <div className={styles.manageList}>
          {allCourses.map((c:any)=><div key={c.id} className={styles.manageRow}><Link href={`/course/${c.slug}`}><CourseIcon icon={c.icon_key}/><span><b>{c.name}</b><small>{c.short_description||'مادة دراسية'}</small></span></Link><MyCourseToggle courseId={c.id} initial={false}/></div>)}
          {!allCourses.length&&<div className="empty-state"><b>جميع المواد المنشورة مضافة إلى My Courses ✓</b></div>}
        </div>
      </details>
    </>}

    {tab==='curriculum'&&(academic?<AcademicCurriculumMap {...academic} initialTimetable={timetable}/>:<div role="alert" className="empty-state"><b>تعذّر تحميل الخطة الدراسية</b><p>لم نعرض أهلية أو جدولًا دون التحقق من بيانات الخطة في LAB.</p><Link href="/my-library?tab=curriculum">إعادة المحاولة</Link><span className="sr-only">{academicError}</span></div>)}

    {tab==='saved'&&<>
      <div className="section-heading"><div><h2>ملفاتي المحفوظة</h2><p className={styles.helper}>الملفات التي حفظتها للرجوع إليها بسرعة.</p></div></div>
      <div className="resource-list spaced">{saved.map((r:any)=><ResourceCard key={r.id} r={r} showCourse/>)}{!saved.length&&<div className="empty-state"><Icon name="bookmark" size={40}/><b>لم تحفظ أي ملفات بعد</b><p>افتح أي ملف واضغط «حفظ»، وستجده هنا للرجوع إليه بسرعة.</p><Link className={styles.emptyAction} href="/courses">استعراض الملفات</Link></div>}</div>
    </>}

    {tab==='notifications'&&<>
      <div className={styles.notice}><Icon name="bell" size={20}/><span>تصلك التحديثات عن المساقات التي تتابعها. حفظ ملف لا يشترك في تنبيهات المساق تلقائيًا.</span></div>
      {notificationsR.error?<div role="alert" className="empty-state"><b>تعذّر تحميل الإشعارات</b><Link href="/my-library?tab=notifications">إعادة المحاولة</Link></div>:<NotificationList initial={notificationsR.data||[]}/>}
    </>}
  </StudentFrame>;
}
