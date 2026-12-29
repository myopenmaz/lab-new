import {redirect} from 'next/navigation';
import TeamLoginGateway from '../../components/TeamLoginGateway';
import ForcePasswordChange from '../../components/ForcePasswordChange';
import {currentAdmin} from '../../lib/auth';

export const dynamic='force-dynamic';
export default async function TeamPage(){
  const a=await currentAdmin();
  if(a?.admin_users?.must_change_password)return <ForcePasswordChange displayName={a.admin_users.display_name} username={a.admin_users.username}/>;
  if(a)redirect('/admin');
  return <TeamLoginGateway/>;
}
