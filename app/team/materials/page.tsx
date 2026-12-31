import Link from 'next/link';
import {redirect} from 'next/navigation';
import {currentAdmin,canPreviewTeamPdf} from '../../../lib/auth';
import {dbAdmin} from '../../../lib/db';
import {clientAdminAccount} from '../../../lib/client-account';
import {RESOURCE_TYPE_LABELS} from '../../../lib/constants';
import TeamMaterialFilters from '../../../components/TeamMaterialFilters';
import TeamWorkspaceShell from '../../../components/TeamWorkspaceShell';
import './team-materials.css';

export const dynamic='force-dynamic';
export default async function TeamMaterials({searchParams}:{searchParams:Promise<{q?:string}>}){
  const admin=await currentAdmin();
  if(!canPreviewTeamPdf(admin))redirect('/team');
  const sb=dbAdmin();
  const {data,error}=await sb.from('resources').select('id,course_id,chapter,type,original_filename,contributor_name,uploaded_by_member_id,file_size_bytes,created_at,published,courses!inner(name,published,archived_at),admin_users!resources_uploaded_by_member_id_fkey(display_name,username)').eq('published',true).is('archived_at',null).eq('courses.published',true).is('courses.archived_at',null).order('created_at',{ascending:false}).limit(1000);
  const {q=''}=await searchParams;
  return <TeamWorkspaceShell member={clientAdminAccount(admin.admin_users)} active="team-materials"><div className="team-library" dir="rtl"><header><Link href="/admin">← مساحة الفريق</Link><h1>مكتبة ملفات الفريق</h1><p>يمكن لجميع أعضاء الفريق مراجعة ملفات CBC المنشورة، بصرف النظر عن منشئ الملف أو رافعه.</p></header>
    {error?<p role="alert">تعذر تحميل الملفات. حاول تحديث الصفحة.</p>:<TeamMaterialFilters initialQuery={q} resources={(data||[]).map((r:any)=>{const{admin_users,courses,...rest}=r;return{...rest,course_name:courses?.name||'',uploader_name:admin_users?.display_name||admin_users?.username||'غير مسجل',type_label:RESOURCE_TYPE_LABELS[r.type]||r.type}})}/>}
  </div></TeamWorkspaceShell>;
}
