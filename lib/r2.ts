import crypto from 'node:crypto';
async function bucket(){const {env}=await import('cloudflare:workers');return env.CBC_FILES;}
export function createR2ObjectKey(courseId:string,type:string){const now=new Date();return `resources/${now.getUTCFullYear()}/${String(now.getUTCMonth()+1).padStart(2,'0')}/${courseId}/${type}/${crypto.randomUUID()}.pdf`;}
export async function putR2Object(key:string,body:any,contentType='application/pdf'){const b=await bucket();const result=await b.put(key,body,{httpMetadata:{contentType}});return {etag:String(result?.httpEtag||result?.etag||'').replace(/^"|"$/g,'')};}
export async function headR2Object(key:string){const b=await bucket();const o=await b.head(key);if(!o)return null;return {size:Number(o.size||0),contentType:String(o.httpMetadata?.contentType||''),etag:String(o.httpEtag||o.etag||'').replace(/^"|"$/g,'')};}
export async function getR2Object(key:string,range?:{offset:number;length:number}){const b=await bucket();return b.get(key,range?{range}:undefined);}
export async function deleteR2Object(key:string){const b=await bucket();await b.delete(key);}
