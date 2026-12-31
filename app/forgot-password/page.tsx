import GatewayShell from '../../components/GatewayShell';
import ForgotPasswordForm from '../../components/ForgotPasswordForm';

export const metadata={title:'استعادة كلمة المرور · Code Blue Library',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';

export default async function ForgotPasswordPage({searchParams}:{searchParams:Promise<{portal?:string}>}){
  const {portal}=await searchParams;
  const team=portal==='team';
  return <GatewayShell
    brandTitle={team?'CODE BLUE TEAM':'CODE BLUE LIBRARY'}
    brandSubtitle={team?'Team Portal · Internal Access':'Student Portal · By Students · For Students'}
    switchHref={team?'/team':'/'}
    switchLabel={team?'العودة إلى بوابة الأعضاء ←':'العودة إلى بوابة الطلاب ←'}
    note="Code Blue Crew · Academic Library">
    <ForgotPasswordForm portal={team?'team':'student'}/>
  </GatewayShell>;
}
