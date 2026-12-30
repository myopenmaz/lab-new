import {assertLabEnvironment} from '../../../lib/lab-boundary';
import {healthCheckD1} from '../../../lib/db';
export const dynamic='force-dynamic';

export async function GET(){
 const {env}=await import('cloudflare:workers');
 try { assertLabEnvironment(env); }
 catch { return Response.json({status:'degraded',service:'cbc-lab-platform',error:'lab_config_not_ready'}, {status:503,headers:{'Cache-Control':'no-store'}}); }
 const checks:{r2:string;d1:string}={r2:'unknown',d1:'unknown'};

 try{await env.CBC_FILES.list({limit:1});checks.r2='ok'}catch{checks.r2='error'}

 try{checks.d1=(await healthCheckD1())?'ok':'error'}catch{checks.d1='error'}

 const healthy=checks.r2==='ok'&&checks.d1==='ok';
 return Response.json(
  {status:healthy?'healthy':'degraded',service:'cbc-lab-platform',checks,timestamp:new Date().toISOString()},
  {status:healthy?200:503,headers:{'Cache-Control':'no-store'}}
 );
}
