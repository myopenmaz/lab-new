import Link from 'next/link';
import {redirect,notFound} from 'next/navigation';
import {currentAdmin,canPreviewTeamPdf,can} from '../../../../lib/auth';
import {dbAdmin} from '../../../../lib/db';
import {clientAdminAccount} from '../../../../lib/client-account';
import {RESOURCE_TYPE_LABELS} from '../../../../lib/constants';
import '../team-materials.css';
import ReportProblem from '../../../../components/ReportProblem';
import TeamPdfViewer from '../../../../components/TeamPdfViewer';
import TeamMaterialActions from '../../../../components/TeamMaterialActions';
import TeamWorkspaceShell from '../../../../components/TeamWorkspaceShell';

export const dynamic='force-dynamic';

export default async function TeamPdfPage({params}:{params:Promise<{id:string}>}){
 const admin=await currentAdmin();if(!canPreviewTeamPdf(admin))redirect('/team');
 const {id}=await params;
 const {data:r}=await dbAdmin().from('resources')
  .select('id,original_filename,course_id,chapter,type,contributor_name,published,archived_at,file_size_bytes,created_at,updated_at,uploaded_by_member_id,courses!inner(name,published,archived_at),admin_users!resources_uploaded_by_member_id_fkey(display_name,username)')
  .eq('id',id).eq('published',true).is('archived_at',null).eq('courses.published',true).is('courses.archived_at',null).maybeSingle();
 if(!r)return notFound();
 const course=Array.isArray(r.courses)?r.courses[0]:r.courses;
 const uploader=Array.isArray(r.admin_users)?r.admin_users[0]:r.admin_users;
 const size=r.file_size_bytes?`${(Number(r.file_size_bytes)/1024/1024).toFixed(2)} MB`:'غير متاح';
 return <TeamWorkspaceShell member={clientAdminAccount(admin.admin_users)} active="team-materials"><div className="team-library team-pdf" dir="rtl">
  <header>
   <Link href="/team/materials">← رجوع إلى الملفات</Link>
   <h1>{r.original_filename}</h1>
   <p>{course?.name} · {r.chapter||'بلا فصل'} · {r.contributor_name||'غير مسجل'}</p>
   <nav>
    <a href={`/api/resources/${r.id}/download`} download>تنزيل PDF</a>
    <ReportProblem resourceId={r.id} portal="team"/>
   </nav>
  </header>
  <section className="team-pdf-meta" aria-label="بيانات الملف">
   <div><span>المادة</span><b>{course?.name||'—'}</b></div>
   <div><span>التصنيف</span><b>{RESOURCE_TYPE_LABELS[r.type]||r.type}</b></div>
   <div><span>الفصل / الموضوع</span><b>{r.chapter||'—'}</b></div>
   <div><span>المنشئ</span><b>{r.contributor_name||'غير مسجل'}</b></div>
   <div><span>رفعه</span><b>{uploader?.display_name||uploader?.username||'غير مسجل'}</b></div>
   <div><span>تاريخ الرفع</span><b>{new Date(r.created_at).toLocaleString('ar-JO')}</b></div>
   <div><span>الحجم</span><b>{size}</b></div>
   <div><span>الحالة</span><b>{r.published?'منشور':'غير منشور'}</b></div>
  </section>
  <TeamMaterialActions resourceId={r.id} canEdit={can(admin,'edit_resources')} canDelete={can(admin,'delete_resources')}/>
  <TeamPdfViewer resourceId={r.id} title={r.original_filename}/>
 </div></TeamWorkspaceShell>;
}
