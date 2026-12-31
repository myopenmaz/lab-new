import GatewayShell from '../../components/GatewayShell';
import ResetPasswordForm from '../../components/ResetPasswordForm';

export const metadata={title:'تعيين كلمة مرور جديدة · Code Blue Library',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';

export default async function ResetPasswordPage({searchParams}:{searchParams:Promise<{token?:string}>}){
  const {token}=await searchParams;
  return <GatewayShell brandTitle="CODE BLUE LIBRARY" brandSubtitle="Student Portal · By Students · For Students" switchHref="/" switchLabel="العودة إلى بوابة الطلاب ←" note="Code Blue Crew Nursing Team · Academic Library">
    <ResetPasswordForm token={typeof token==='string'?token:''}/>
  </GatewayShell>;
}
