import { NextResponse } from 'next/server';
import { currentAdmin, passwordChangeRequired } from '../../../../lib/auth';
import {dbAdmin} from '../../../../lib/db';
import {consumeRateLimit} from '../../../../lib/security-rate-limit';

export async function POST(req:Request){
  const session=await currentAdmin();
  const actor=session?.admin_users;
  if(!actor) return NextResponse.json({error:'Forbidden'},{status:403});
  if(passwordChangeRequired(session)) return NextResponse.json({error:'Password change required',code:'PASSWORD_CHANGE_REQUIRED'},{status:403,headers:{'Cache-Control':'no-store'}});

  const limiter=await consumeRateLimit('activity-log',[String(actor.id)],60,10*60);
  if(!limiter.allowed)return NextResponse.json({error:'Too many activity events'},{status:429,headers:{'Retry-After':String(limiter.retryAfter)}});

  let body:any={};
  try{body=await req.json()}catch{return NextResponse.json({error:'Invalid request'},{status:400})}
  const action=String(body.action||'').slice(0,120);
  if(!/^[a-z0-9_:-]{1,120}$/i.test(action)) return NextResponse.json({error:'Invalid action'},{status:400});

  const detailsRaw=body.details && typeof body.details==='object' ? body.details : {};
  let details:any={};
  try{
    const serialized=JSON.stringify(detailsRaw);
    if(serialized.length<=3000)details=JSON.parse(serialized);
  }catch{}

  const {error}=await dbAdmin().from('activity_logs').insert({
    actor_user_id:actor.id,
    actor_username:actor.username,
    actor_name:actor.display_name||actor.username,
    action,
    entity_type:String(body.entity_type||'').slice(0,80)||null,
    entity_id:String(body.entity_id||'').slice(0,160)||null,
    entity_label:String(body.entity_label||'').slice(0,300)||null,
    details
  });
  if(error) return NextResponse.json({error:error.message},{status:400});
  return NextResponse.json({ok:true});
}
