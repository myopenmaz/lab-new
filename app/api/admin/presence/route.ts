import {NextResponse} from 'next/server';
import {currentAdmin,isActivePrimaryAdminSession,passwordChangeRequired} from '../../../../lib/auth';
import {getPresenceSnapshot} from '../../../../lib/presence';

export const dynamic='force-dynamic';

export async function GET(){
  const admin=await currentAdmin();
  if(passwordChangeRequired(admin)){
    return NextResponse.json({error:'Password change required',code:'PASSWORD_CHANGE_REQUIRED'},{status:403,headers:{'Cache-Control':'no-store'}});
  }
  if(!isActivePrimaryAdminSession(admin)){
    return NextResponse.json({error:'Forbidden'},{status:403,headers:{'Cache-Control':'no-store'}});
  }
  try{
    const snapshot=await getPresenceSnapshot();
    return NextResponse.json(snapshot,{headers:{'Cache-Control':'no-store'}});
  }catch(e:any){
    return NextResponse.json({error:e?.message||'Presence unavailable'},{status:500,headers:{'Cache-Control':'no-store'}});
  }
}
