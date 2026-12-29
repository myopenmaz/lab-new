import {assertLabSupabaseUrl} from '../../../lib/lab-boundary';
export const dynamic='force-dynamic';

export async function GET(){
 const {env}=await import('cloudflare:workers');
 let labUrl: string;
 try { labUrl=assertLabSupabaseUrl(env.SUPABASE_URL,env.CBC_LAB_SUPABASE_REF); }
 catch { return Response.json({status:'degraded',service:'cbc-lab-platform',error:'lab_config_not_ready'}, {status:503}); }
 const checks:{r2:string;supabase:string;supabaseAdmin:string}={r2:'unknown',supabase:'unknown',supabaseAdmin:'unknown'};

 try{await env.CBC_FILES.list({limit:1});checks.r2='ok'}catch{checks.r2='error'}

 try{
  const response=await fetch(`${labUrl}/auth/v1/health`,{
   headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY},
   cache:'no-store'
  });
  checks.supabase=response.ok?'ok':'error';
 }catch{checks.supabase='error'}

 try{
  const key=String(env.SUPABASE_SECRET_KEY||'');
  if(!key){
   checks.supabaseAdmin='missing';
  }else{
   const paths=[
    '/rest/v1/curriculum_versions?select=id&limit=1',
    '/rest/v1/search_events?select=id&limit=1',
    '/rest/v1/resource_reports?select=id&limit=1'
   ];
   const results=await Promise.all(paths.map(path=>fetch(`${labUrl}${path}`,{
    headers:{apikey:key,Accept:'application/json'},
    cache:'no-store'
   })));
   checks.supabaseAdmin=results.every(r=>r.ok)?'ok':'error';
  }
 }catch{checks.supabaseAdmin='error'}

 const healthy=checks.r2==='ok'&&checks.supabase==='ok'&&checks.supabaseAdmin==='ok';
 return Response.json(
  {status:healthy?'healthy':'degraded',service:'cbc-lab-platform',checks,timestamp:new Date().toISOString()},
  {status:healthy?200:503,headers:{'Cache-Control':'no-store'}}
 );
}
