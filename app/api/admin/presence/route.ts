import {NextResponse} from 'next/server';
import {currentAdmin} from '../../../../lib/auth';
import {getPresenceSnapshot} from '../../../../lib/presence';

export const dynamic='force-dynamic';

export async function GET(){
  const admin=await currentAdmin();
  if(!admin?.admin_users||admin.admin_users.role!=='primary_admin'){
    return NextResponse.json({error:'Forbidden'},{status:403,headers:{'Cache-Control':'no-store'}});
  }
  try{
    const snapshot=await getPresenceSnapshot();
    return NextResponse.json(snapshot,{headers:{'Cache-Control':'no-store'}});
  }catch(e:any){
    return NextResponse.json({error:e?.message||'Presence unavailable'},{status:500,headers:{'Cache-Control':'no-store'}});
  }
}
