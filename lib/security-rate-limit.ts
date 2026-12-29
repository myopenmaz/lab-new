import crypto from 'node:crypto';
import {isIP} from 'node:net';
import {supabaseAdmin} from './supabase';

export function clientIp(req:Request){
  // The LAB Worker is reached through Cloudflare; forwarded headers supplied
  // by clients cannot be used as rate-limit identities.
  const ip=(req.headers.get('cf-connecting-ip')||'').trim();
  return isIP(ip)?ip:'unknown';
}

function digest(scope:string,parts:string[]){
  return `${scope}:${crypto.createHash('sha256').update(parts.join('|')).digest('hex')}`;
}

export async function consumeRateLimit(scope:string,parts:string[],limit:number,windowSeconds:number,failClosed=false){
  try{
    const key=digest(scope,parts);
    const {data,error}=await supabaseAdmin().rpc('consume_security_rate_limit',{p_key:key,p_limit:limit,p_window_seconds:windowSeconds});
    if(error) throw error;
    const row=Array.isArray(data)?data[0]:data;
    if(failClosed&&(typeof row?.allowed!=='boolean'||!Number.isInteger(row?.remaining)||row.remaining<0||row.remaining>limit||!Number.isInteger(row?.retry_after)||row.retry_after<0))throw new Error('Invalid rate-limit response');
    return {allowed:row?.allowed!==false,remaining:Number(row?.remaining??limit),retryAfter:Number(row?.retry_after??windowSeconds),unavailable:false};
  }catch(error){
    console.error('rate-limit check failed',{scope,code:typeof error==='object'&&error!==null&&'code' in error?String(error.code):'unavailable'});
    return {allowed:!failClosed,remaining:failClosed?0:limit,retryAfter:0,unavailable:failClosed};
  }
}
