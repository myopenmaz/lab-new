import fs from 'node:fs';
const cfg=JSON.parse(fs.readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8'));
const errors=[];
const v=cfg.vars||{};
if(cfg.name!=='cbc-lab-platform') errors.push('Worker must be cbc-lab-platform');
if(v.CBC_ENV!=='lab') errors.push('CBC_ENV must equal lab');
if(cfg.account_id!=='ba1f2def30a7a66874fe4fd977275d7f') errors.push('Cloudflare account must be the LAB account');
if(v.CBC_LAB_SUPABASE_REF!=='cmdqjkgsiyjyrijxhiiw'||v.SUPABASE_URL!=='https://cmdqjkgsiyjyrijxhiiw.supabase.co') errors.push('Supabase target must be the LAB project');
if((cfg.r2_buckets||[]).length!==1||cfg.r2_buckets[0].bucket_name!=='cbc-lab-files') errors.push('R2 must be Lab-only bucket');
if(JSON.stringify(cfg).includes('ansdwoahdpttgzoovlbr')||JSON.stringify(cfg).includes('codebluecrew-production')||JSON.stringify(cfg).includes('codebluecrewcbc.workers.dev')) errors.push('Production reference in lab config');
for(const k of ['SUPABASE_PUBLISHABLE_KEY','SUPABASE_SECRET_KEY','SUPABASE_SERVICE_ROLE_KEY']) if(Object.hasOwn(v,k)) errors.push('Never commit Cloudflare secrets in Wrangler vars: '+k);
if(/sb_publishable_|sb_secret_|eyJhbGciOi/.test(JSON.stringify(cfg))) errors.push('API credentials must be provisioned as Cloudflare Worker Secrets');
if(fs.existsSync(new URL('../.github/workflows/deploy-cloudflare.yml',import.meta.url))||fs.existsSync(new URL('../.github/workflows/preview-cloudflare.yml',import.meta.url))) errors.push('Production workflow present');
if(process.argv.includes('--strict')) {
 if(!/^[a-z0-9]{20}$/.test(String(v.CBC_LAB_SUPABASE_REF||''))) errors.push('Set real Lab Supabase project ref');
 if(v.SUPABASE_URL!==`https://${v.CBC_LAB_SUPABASE_REF}.supabase.co`) errors.push('Supabase URL must match Lab project ref');
 // Validate runtime bindings using Cloudflare Worker Secrets, not source files.
 if(process.env.CLOUDFLARE_ACCOUNT_ID!=='ba1f2def30a7a66874fe4fd977275d7f') errors.push('Cloudflare account must be the lab account');
}
if(errors.length){console.error('CBC LAB PREFLIGHT FAILED\n'+errors.map(x=>' - '+x).join('\n'));process.exitCode=1;}
else console.log('CBC Lab config check passed'+(process.argv.includes('--strict')?' (strict)':' (static; NOT DEPLOY READY)'));
