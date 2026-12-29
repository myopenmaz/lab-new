import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const read=(p)=>readFileSync(new URL(p,root),'utf8');
test('LAB runtime config never contains API credentials or Production IDs',()=>{
 const raw=read('wrangler.jsonc');
 const cfg=JSON.parse(raw);
 assert.equal(cfg.name,'cbc-lab-platform');
 assert.equal(cfg.vars?.CBC_ENV,'lab');
 assert.equal(cfg.vars?.CBC_LAB_SUPABASE_REF,'cmdqjkgsiyjyrijxhiiw');
 assert.equal(cfg.vars?.SUPABASE_URL,'https://cmdqjkgsiyjyrijxhiiw.supabase.co');
 assert.deepEqual(cfg.r2_buckets?.map(b=>({binding:b.binding,bucket_name:b.bucket_name})),[{binding:'CBC_FILES',bucket_name:'cbc-lab-files'}]);
 assert.equal(Object.hasOwn(cfg.vars,'SUPABASE_PUBLISHABLE_KEY'),false);
 assert.equal(Object.hasOwn(cfg.vars,'SUPABASE_SECRET_KEY'),false);
 assert.equal(Object.hasOwn(cfg.vars,'SUPABASE_SERVICE_ROLE_KEY'),false);
 assert.doesNotMatch(raw,/(?:sb_secret_|sb_publishable_|eyJhbGciOi|ansdwoahdpttgzoovlbr|codebluecrew-production)/);
 for(const p of ['.github/workflows/deploy-cloudflare.yml','.github/workflows/preview-cloudflare.yml'])assert.equal(existsSync(new URL(p,root)),false);
});
test('Strict preflight is not a replacement for remote secrets or Worker readiness',()=>{
 const s=read('scripts/lab-preflight.mjs');
 assert.match(s,/CBC_LAB_SUPABASE_REF/);
 assert.match(s,/Cloudflare Worker Secrets/);
 assert.match(s,/CLOUDFLARE_ACCOUNT_ID/);
});
