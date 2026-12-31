import {NextResponse} from 'next/server';
import {currentAdmin,passwordChangeRequired} from '../../../lib/auth';
import {currentStudent} from '../../../lib/student-auth';
import {dbAdmin} from '../../../lib/db';
import {consumeRateLimit} from '../../../lib/security-rate-limit';

export const dynamic='force-dynamic';

export async function POST(){
  const now=new Date().toISOString();
  const sb=dbAdmin();

  const admin=await currentAdmin();
  if(admin?.admin_users&&passwordChangeRequired(admin)){
    return NextResponse.json({error:'Password change required',code:'PASSWORD_CHANGE_REQUIRED'},{status:403,headers:{'Cache-Control':'no-store'}});
  }
  if(admin?.admin_users){
    const memberId=String(admin.admin_users.id);
    const memberLimit=await consumeRateLimit('presence-member',[memberId],30,5*60);
    if(!memberLimit.allowed)return NextResponse.json({error:'Too many requests'},{status:429,headers:{'Retry-After':String(memberLimit.retryAfter),'Cache-Control':'no-store'}});
    await sb.from('member_presence').upsert({member_id:memberId,last_seen_at:now},{onConflict:'member_id'});
    return NextResponse.json({ok:true,kind:'member'},{headers:{'Cache-Control':'no-store'}});
  }

  const studentSession=await currentStudent();
  const studentId=studentSession?.student?.id;
  if(studentId){
    const studentLimit=await consumeRateLimit('presence-student',[String(studentId)],30,5*60);
    if(!studentLimit.allowed)return NextResponse.json({error:'Too many requests'},{status:429,headers:{'Retry-After':String(studentLimit.retryAfter),'Cache-Control':'no-store'}});
    await sb.from('student_presence').upsert(
      {student_id:studentId,last_seen_at:now},
      {onConflict:'student_id'}
    );
    return NextResponse.json({ok:true,kind:'student'},{headers:{'Cache-Control':'no-store'}});
  }

  // Anonymous/login-page traffic is intentionally not counted. The library requires
  // student authentication, so analytics are keyed to real student accounts instead
  // of browser cookies, devices, refreshes, or deployment domains.
  return NextResponse.json({ok:true,kind:'guest'},{headers:{'Cache-Control':'no-store'}});
}
