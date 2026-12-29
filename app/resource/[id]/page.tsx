import Link from 'next/link';
import {notFound} from 'next/navigation';
import StudentFrame from '../../../components/StudentFrame';
import ResourceActions from '../../../components/ResourceActions';
import ResourceCard from '../../../components/ResourceCard';
import Icon from '../../../components/Icon';
import {RESOURCE_TYPE_LABELS} from '../../../lib/constants';
import {requireStudent,unreadNotifications} from '../../../lib/student-page';
import {supabaseAdmin} from '../../../lib/supabase';
import {logStudentActivity} from '../../../lib/student-auth';
import {similarResources} from '../../../lib/recommendations';
import ReportProblem from '../../../components/ReportProblem';
import StudentPdfPreview from '../../../components/StudentPdfPreview';

export const dynamic='force-dynamic';

export default async function ResourcePage({params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  const s=await requireStudent();
  const sb=supabaseAdmin();
  const [unread,rR]=await Promise.all([
    unreadNotifications(s.student.id),
    sb.from('resources').select('*,courses(name,slug,published,archived_at)').eq('id',id).eq('published',true).is('archived_at',null).maybeSingle()
  ]);
  const r:any=rR.data;
  const c:any=Array.isArray(r?.courses)?r.courses[0]:r?.courses;
  if(!r||!c?.published||c?.archived_at) return notFound();
  const contributorName=r.contributor_name||'Code Blue Crew';
  const similar=await similarResources(id,4);
  await logStudentActivity(s.student.id,'view',id,{course_id:r.course_id,type:r.type,chapter:r.chapter||null});

  return <StudentFrame student={s.student} unread={unread} active="/courses">
    <div className="resource-detail">
      <Link href={`/course/${c?.slug||''}`} className="back-link"><Icon name="arrow" size={18}/>العودة إلى {c?.name||'المادة'}</Link>
      <div className="resource-detail-card"><div className="big-file-icon">PDF</div><div><span className="type-badge">{RESOURCE_TYPE_LABELS[r.type]||r.type}</span><h1>{r.original_filename||'ملف دراسي'}</h1><p>{r.chapter||'دون فصل محدد'}</p></div></div>
      <div className="resource-meta">
        <div><span>المساهم</span>{r.contributor_member_id?<Link className="contributor-link" href={`/contributor/${r.contributor_member_id}`}><b>{contributorName}</b><small>عرض جميع مساهماته</small></Link>:<b>{contributorName}</b>}</div>
        <div><span>التحميلات</span><b>{Number(r.download_count||0).toLocaleString('ar-JO')}</b></div>
        <div><span>تاريخ الإضافة</span><b>{new Date(r.created_at).toLocaleDateString('ar-JO')}</b></div>
      </div>
      <StudentPdfPreview resourceId={r.id} title={r.original_filename||'ملف دراسي'}/>
      <ResourceActions resourceId={r.id}/>
      <ReportProblem resourceId={r.id}/>
    </div>
    {similar.length>0&&<section className="similar-section">
      <div className="section-heading"><div><h2>مواد مشابهة</h2><small>من نفس المادة والفصل أو أنواع محتوى مكملة</small></div></div>
      <div className="resource-list">{similar.map((x:any)=><ResourceCard key={x.id} r={x}/>)}</div>
    </section>}
  </StudentFrame>;
}
