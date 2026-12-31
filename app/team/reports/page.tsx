import Link from 'next/link';
import {redirect} from 'next/navigation';
import {currentAdmin,can} from '../../../lib/auth';
import {dbAdmin} from '../../../lib/db';
import {clientAdminAccount} from '../../../lib/client-account';
import ReportQueue from '../../../components/ReportQueue';
import TeamWorkspaceShell from '../../../components/TeamWorkspaceShell';
import '../materials/team-materials.css';
export const dynamic='force-dynamic';
export default async function TeamReports(){
 const admin=await currentAdmin();if(!admin||!can(admin,'moderate_comments'))redirect('/team');
 const sb=dbAdmin();const {data,error}=await sb.from('resource_reports').select('*').order('created_at',{ascending:false}).limit(200);
 if(error){console.error('CBC report queue load failed',{code:error.code,message:error.message,details:error.details,hint:error.hint});return <TeamWorkspaceShell member={clientAdminAccount(admin.admin_users)} active="reports"><div className="team-library" dir="rtl"><Link href="/admin">← مساحة الفريق</Link><p role="alert">تعذر تحميل البلاغات الآن. أعد المحاولة بعد قليل.</p></div></TeamWorkspaceShell>;}
 const ids=Array.from(new Set((data||[]).map(r=>r.resource_id).filter(Boolean))) as string[];
 const studentIds=Array.from(new Set((data||[]).map(r=>r.reporter_student_id).filter(Boolean))) as string[];
 const [resources,students]=await Promise.all([ids.length?sb.from('resources').select('id,original_filename,published,archived_at,course_id,courses(name)').in('id',ids):Promise.resolve({data:[]}),studentIds.length?sb.from('students').select('id,name').in('id',studentIds):Promise.resolve({data:[]})]);
 if('error' in resources&&resources.error)console.error('CBC report queue material context failed',{code:resources.error.code,message:resources.error.message});
 if('error' in students&&students.error)console.error('CBC report queue reporter context failed',{code:students.error.code,message:students.error.message});
 const byResource=new Map((resources.data||[]).map((r:any)=>[r.id,r]));const byStudent=new Map((students.data||[]).map((r:any)=>[r.id,r]));
 const enriched=(data||[]).map((r:any)=>({...r,resource:byResource.get(r.resource_id),reporter:byStudent.get(r.reporter_student_id)}));
 return <TeamWorkspaceShell member={clientAdminAccount(admin.admin_users)} active="reports"><div className="team-library" dir="rtl"><header><Link href="/admin">← مساحة الفريق</Link><h1>بلاغات المشكلات</h1><p>مراجعة المشكلات التي أبلغ عنها الطلاب أو الفريق.</p></header><ReportQueue initial={enriched}/></div></TeamWorkspaceShell>;
}
