import fs from 'node:fs';
const cfg=JSON.parse(fs.readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8'));
const errors=[];
const v=cfg.vars||{};
const expectedWorker='lab-new';
const expectedAccount='ea606c8df99a64c9e4cecd5f9a5dc021';
if(cfg.name!==expectedWorker) errors.push(`Worker must be ${expectedWorker}`);
if(v.CBC_ENV!=='lab') errors.push('CBC_ENV must equal lab');
if(cfg.account_id!==expectedAccount) errors.push('Cloudflare account must be the LAB account');
const d1=cfg.d1_databases||[];
if(d1.length!==1||d1[0].binding!=='DB'||d1[0].database_name!=='cbc-lab-db'||!/^[0-9a-f-]{36}$/i.test(String(d1[0].database_id||''))) errors.push('D1 must bind DB to Lab database cbc-lab-db');
if((cfg.r2_buckets||[]).length!==1||cfg.r2_buckets[0].binding!=='CBC_FILES'||cfg.r2_buckets[0].bucket_name!=='cbc-lab-files') errors.push('R2 must bind CBC_FILES to Lab-only bucket cbc-lab-files');
for(const k of ['CBC_LAB_SUPABASE_REF','SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','SUPABASE_SECRET_KEY','SUPABASE_SERVICE_ROLE_KEY']) if(Object.hasOwn(v,k)) errors.push('Legacy Supabase variable must not be configured: '+k);
if(/cmdqjkgsiyjyrijxhiiw|supabase\.co/i.test(JSON.stringify(cfg))) errors.push('Legacy Supabase reference in lab config');
if(JSON.stringify(cfg).includes('ansdwoahdpttgzoovlbr')||JSON.stringify(cfg).includes('codebluecrew-production')||JSON.stringify(cfg).includes('codebluecrewcbc.workers.dev')) errors.push('Production reference in lab config');
if(/sb_publishable_|sb_secret_|eyJhbGciOi/.test(JSON.stringify(cfg))) errors.push('API credentials must never be committed');
if(fs.existsSync(new URL('../.github/workflows/deploy-cloudflare.yml',import.meta.url))||fs.existsSync(new URL('../.github/workflows/preview-cloudflare.yml',import.meta.url))) errors.push('Production workflow present');
if(process.argv.includes('--strict')) {
 if(!d1[0]?.database_id) errors.push('Set real D1 database id for cbc-lab-db');
 if(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_ACCOUNT_ID!==expectedAccount) errors.push('Cloudflare account must be the lab account');
}
if(errors.length){console.error('CBC LAB PREFLIGHT FAILED\n'+errors.map(x=>' - '+x).join('\n'));process.exitCode=1;}
else console.log('CBC Lab config check passed'+(process.argv.includes('--strict')?' (strict)':' (static; NOT DEPLOY READY)'));
