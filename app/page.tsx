import {redirect} from 'next/navigation';
import Image from 'next/image';
import StudentLoginGateway from '../components/StudentLoginGateway';
import ForcePasswordChange from '../components/ForcePasswordChange';
import {currentAdmin} from '../lib/auth';
import {currentStudent} from '../lib/student-auth';
import {getSiteSettings} from '../lib/site';

export const dynamic='force-dynamic';

export default async function Page(){
 const a=await currentAdmin();
 if(a?.admin_users?.must_change_password)return <ForcePasswordChange displayName={a.admin_users.display_name} username={a.admin_users.username}/>;
 if(a)redirect('/admin');

 const [s,settings]=await Promise.all([currentStudent(),getSiteSettings()]);
 if(settings.maintenance_mode)return <div className="gateway-page"><div className="gateway-card maintenance-card"><Image src="/code-blue-logo.jpg" alt="CBC" width={110} height={110}/><h1>{settings.maintenance_title}</h1><p>{settings.maintenance_message}</p><a className="primary-btn" href="/team">تسجيل دخول أعضاء الفريق</a><small>تظل لوحة الإدارة متاحة أثناء الصيانة.</small></div></div>;
 if(s)redirect('/library');
 return <StudentLoginGateway/>;
}
