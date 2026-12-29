import Image from 'next/image';import {getSiteSettings} from '../../lib/site';
export const dynamic='force-dynamic';
export default async function Maintenance(){const s=await getSiteSettings();return <div className="gateway-page"><div className="gateway-card maintenance-card"><Image src="/code-blue-logo.jpg" alt="CBC" width={110} height={110}/><h1>{s.maintenance_title}</h1><p>{s.maintenance_message}</p><a className="primary-btn" href="/">العودة إلى بوابة الدخول</a><small>يمكن لأعضاء الفريق تسجيل الدخول لإدارة الموقع أثناء الصيانة.</small></div></div>}
