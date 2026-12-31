import GatewayShell from '../../components/GatewayShell';
import {getSiteSettings} from '../../lib/site';
export const dynamic='force-dynamic';
export default async function Maintenance(){const s=await getSiteSettings();return <GatewayShell brandTitle={s.maintenance_title} brandSubtitle={s.maintenance_message} note="يمكن لأعضاء الفريق تسجيل الدخول لإدارة الموقع أثناء الصيانة."><a className="primary-btn" href="/">العودة إلى بوابة الدخول</a></GatewayShell>}
