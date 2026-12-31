import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import net from 'node:net';
import ts from 'typescript';

const source=readFileSync(new URL('../lib/security-rate-limit.ts',import.meta.url),'utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
function loadLimiter(rpc){
 const exports={};
 vm.runInNewContext(compiled,{exports,console:{error(){}},require(name){
  if(name==='node:crypto')return crypto;
  if(name==='node:net')return net;
  if(name==='./db')return {dbAdmin:()=>({rpc})};
  throw Error('unexpected dependency');
 }});
 return exports;
}

test('rate-limit identity ignores caller-controlled forwarded addresses',()=>{
 const ip=headers=>loadLimiter(()=>{throw Error('unexpected database access')}).clientIp(new Request('https://example.invalid/',{headers}));
 assert.equal(ip({'cf-connecting-ip':'203.0.113.5','x-forwarded-for':'198.51.100.1'}),'203.0.113.5');
 assert.equal(ip({'cf-connecting-ip':'203.0.113.5','x-forwarded-for':'198.51.100.2'}),'203.0.113.5');
 assert.equal(ip({'cf-connecting-ip':'2001:db8::5','x-real-ip':'198.51.100.3'}),'2001:db8::5');
 assert.equal(ip({'x-forwarded-for':'198.51.100.1'}),'unknown');
 assert.equal(ip({'cf-connecting-ip':'999.1.1.1','x-real-ip':'198.51.100.3'}),'unknown');
});

test('authentication throttling fails closed on RPC failures and malformed results',async()=>{
 for(const rpc of [async()=>{throw Error('down')},async()=>({data:null,error:{code:'offline'}}),async()=>({data:null,error:null}),async()=>({data:[],error:null}),async()=>({data:[{allowed:true}],error:null}),async()=>({data:[{allowed:'true',remaining:1,retry_after:10}],error:null}),async()=>({data:[{allowed:true,remaining:-1,retry_after:10}],error:null}),async()=>({data:[{allowed:true,remaining:2,retry_after:-1}],error:null})]){
  const result=await loadLimiter(rpc).consumeRateLimit('login',['synthetic'],8,900,true);
  assert.equal(result.allowed,false);
  assert.equal(result.unavailable,true);
 }
 const allowed=await loadLimiter(async()=>({data:[{allowed:true,remaining:7,retry_after:30}],error:null})).consumeRateLimit('login',['synthetic'],8,900,true);
 assert.equal(allowed.allowed,true);
 assert.equal(allowed.unavailable,false);
 const denied=await loadLimiter(async()=>({data:[{allowed:false,remaining:0,retry_after:30}],error:null})).consumeRateLimit('login',['synthetic'],8,900,true);
 assert.equal(denied.allowed,false);
 assert.equal(denied.unavailable,false);
 const waited=await loadLimiter(async()=>({data:[{allowed:true,remaining:7,retry_after:901}],error:null})).consumeRateLimit('login',['synthetic'],8,900,true);
 assert.equal(waited.allowed,true);
});

test('authentication endpoints return 503 before accessing credentials when the limiter fails',async()=>{
 const limiter=loadLimiter(async()=>{throw Error('offline')});
 for(const [path,body] of [
  ['../app/api/auth/login/route.ts',{username:'synthetic-user',password:'synthetic-password'}],
  ['../app/api/student-auth/login/route.ts',{email:'synthetic@example.invalid',password:'synthetic-password'}],
  ['../app/api/student-auth/signup/route.ts',{name:'Synthetic User',email:'synthetic@example.invalid',password:'synthetic-password'}]
 ]){
  const code=ts.transpileModule(readFileSync(new URL(path,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
  const route={};
  vm.runInNewContext(code,{exports:route,console:{error(){}},require(name){
   if(name==='next/server')return {NextResponse:{json:(payload,options)=>({payload,...options})}};
   if(name.endsWith('/security-rate-limit'))return limiter;
   if(name.endsWith('/request-security'))return {isSameOriginRequest:()=>true,ADMIN_USERNAME_PATTERN:/^[A-Za-z0-9._-]{3,40}$/};
   if(name==='node:crypto')return crypto;
   return {};
  }});
  const response=await route.POST(new Request('https://example.invalid/',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}));
  assert.equal(response.status,503,path);
 }
});
