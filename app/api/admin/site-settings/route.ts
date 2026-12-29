import { NextResponse } from 'next/server';
import { currentAdmin } from '../../../../lib/auth';
import { supabaseAdmin } from '../../../../lib/supabase';
import { defaultSiteSettings, getSiteSettings } from '../../../../lib/site';

export async function GET(){
  const admin=await currentAdmin();
  if(!admin || admin.admin_users?.role!=='primary_admin') return NextResponse.json({error:'Forbidden'},{status:403});
  return NextResponse.json({ok:true,settings:await getSiteSettings()});
}

export async function PATCH(req:Request){
  const admin=await currentAdmin();
  if(!admin || admin.admin_users?.role!=='primary_admin') return NextResponse.json({error:'Primary Administrator only'},{status:403});
  const body=await req.json();
  const allowed=Object.keys(defaultSiteSettings);
  const rows:any[]=[];
  for(const k of allowed){
    if(body[k]===undefined) continue;
    rows.push({key:`site:${k}`,value:k==='maintenance_mode'?String(!!body[k]):String(body[k]??'')});
  }
  if(rows.length){
    const {error}=await supabaseAdmin().from('app_settings').upsert(rows,{onConflict:'key'});
    if(error) return NextResponse.json({error:error.message},{status:400});
  }
  return NextResponse.json({ok:true,settings:await getSiteSettings()});
}
