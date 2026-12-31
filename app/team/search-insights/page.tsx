import Link from 'next/link';
import {redirect} from 'next/navigation';
import {currentAdmin,can} from '../../../lib/auth';
import {dbAdmin} from '../../../lib/db';
import {clientAdminAccount} from '../../../lib/client-account';
import TeamWorkspaceShell from '../../../components/TeamWorkspaceShell';
import '../materials/team-materials.css';
export const dynamic='force-dynamic';
export default async function SearchInsights(){
 const admin=await currentAdmin();if(!admin||!can(admin,'view_student_activity'))redirect('/team');
 const {data,error}=await dbAdmin().from('search_events').select('kind,query,result_count,result_type,result_id,created_at').gte('created_at',new Date(Date.now()-30*86400000).toISOString()).order('created_at',{ascending:false}).limit(2000);
 if(error){console.error('CBC search insights load failed',{code:error.code,message:error.message,details:error.details,hint:error.hint});return <TeamWorkspaceShell member={clientAdminAccount(admin.admin_users)} active="insights"><div className="team-library" dir="rtl"><Link href="/admin">← مساحة الفريق</Link><p role="alert">تعذر تحميل مؤشرات البحث الآن. أعد المحاولة بعد قليل.</p></div></TeamWorkspaceShell>;}
 const counts=new Map<string,number>(),zero=new Map<string,number>(),clicks=new Map<string,number>();
 for(const e of data||[]){if(e.kind==='query'&&e.query){counts.set(e.query,(counts.get(e.query)||0)+1);if(e.result_count===0)zero.set(e.query,(zero.get(e.query)||0)+1)}if(e.kind==='click'&&e.result_type)clicks.set(e.result_type,(clicks.get(e.result_type)||0)+1)}
 const top=(m:Map<string,number>)=>[...m].sort((a,b)=>b[1]-a[1]).slice(0,15);const clickLabel:Record<string,string>={course:'Course',topic:'Topic',material:'Material',creator:'Creator'};
 return <TeamWorkspaceShell member={clientAdminAccount(admin.admin_users)} active="insights"><div className="team-library" dir="rtl"><header><Link href="/admin">← مساحة الفريق</Link><h1>مؤشرات البحث</h1><p>آخر 30 يومًا، بحد أقصى 2000 حدث. لا نخزّن هوية الطالب في أحداث البحث.</p></header><div className="search-insights"><section><h2>عمليات البحث الشائعة</h2>{top(counts).map(([q,n])=><p key={q}>{q} <b>{n}</b></p>)}{!counts.size&&<p>لا توجد بيانات بعد.</p>}</section><section><h2>عمليات بلا نتائج</h2>{top(zero).map(([q,n])=><p key={q}>{q} <b>{n}</b></p>)}{!zero.size&&<p>لا توجد عمليات بلا نتائج.</p>}</section><section><h2>النتائج المفتوحة حسب النوع</h2>{top(clicks).map(([type,n])=><p key={type}>{clickLabel[type]||type} <b>{n}</b></p>)}{!clicks.size&&<p>لم تُفتح نتائج بعد.</p>}</section></div></div></TeamWorkspaceShell>;
}
