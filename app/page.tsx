import {redirect} from 'next/navigation';
import GatewayShell from '../components/GatewayShell';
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
 if(settings.maintenance_mode)return <GatewayShell brandTitle={settings.maintenance_title} brandSubtitle={settings.maintenance_message} note="تظل لوحة الإدارة متاحة أثناء الصيانة."><a className="primary-btn" href="/team">تسجيل دخول أعضاء الفريق</a></GatewayShell>;
 if(s)redirect('/library');
 return <StudentLoginGateway/>;
}
