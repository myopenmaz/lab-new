'use client';

type Metadata={course_id:string;type:string;chapter:string;contributor_member_id?:string};
type UploadState={id:string;parts:Record<string,string>;status?:string;partBytes:number;maxBytes:number;resource?:any;file_size_bytes?:number;original_filename?:string};
const endpoint='/api/resources/multipart';
const delay=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));

async function json(url:string,options?:RequestInit){
  let response:Response;
  try{response=await fetch(url,{credentials:'same-origin',...options});}
  catch{throw new Error('تعذر الاتصال بالموقع. تحقق من الشبكة ثم أعد المحاولة.');}
  const body=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(body.error||`تعذر الرفع (HTTP ${response.status})`);
  return body;
}
function fingerprint(file:File,m:Metadata){
  return 'cbc-upload:'+JSON.stringify([file.name,file.size,file.lastModified,m.course_id,m.type,m.chapter,m.contributor_member_id||'']);
}
function sendPart(id:string,number:number,blob:Blob,signal:AbortSignal,onProgress:(loaded:number)=>void){
  return new Promise<any>((resolve,reject)=>{
    const xhr=new XMLHttpRequest();
    const abort=()=>xhr.abort();
    signal.addEventListener('abort',abort,{once:true});
    const settle=(err?:Error,result?:any)=>{
      signal.removeEventListener('abort',abort);
      if(err)reject(err);else resolve(result);
    };
    xhr.open('PUT',`${endpoint}?id=${encodeURIComponent(id)}&part=${number}`);
    xhr.withCredentials=true;
    xhr.setRequestHeader('Content-Type','application/octet-stream');
    xhr.timeout=120000;
    xhr.upload.onprogress=e=>onProgress(Math.min(blob.size,e.loaded));
    xhr.onabort=()=>settle(new Error('تم إلغاء الرفع'));
    xhr.onerror=()=>settle(new Error('انقطع الاتصال أثناء رفع جزء من الملف'));
    xhr.ontimeout=()=>settle(new Error('انتهت مهلة رفع جزء من الملف'));
    xhr.onload=()=>{
      const data=(()=>{try{return JSON.parse(xhr.responseText)}catch{return {}}})();
      if(xhr.status<200||xhr.status>=300)settle(new Error(data.error||`تعذر رفع الجزء (HTTP ${xhr.status})`));
      else settle(undefined,data);
    };
    if(signal.aborted){settle(new Error('تم إلغاء الرفع'));return;}
    xhr.send(blob);
  });
}

export async function uploadPdf(file:File,metadata:Metadata,signal:AbortSignal,onProgress:(progress:number,phase:'uploading'|'verifying')=>void){
  if(!file.name.toLowerCase().endsWith('.pdf')||file.size<5)throw new Error('اختر ملف PDF صالحًا');
  const key=fingerprint(file,metadata);
  let state:UploadState|null=null;
  const saved=localStorage.getItem(key);
  if(saved){
    try{
      const last=await json(`${endpoint}?id=${encodeURIComponent(saved)}`) as UploadState;
      if(last.file_size_bytes===file.size&&last.original_filename===file.name&&last.status!=='aborted'
        &&last.status!=='completed')state=last;
      else if(last.status==='completed'&&last.resource){localStorage.removeItem(key);return last.resource;}
      else localStorage.removeItem(key);
    }catch(error:any){
      // Preserve the session when status lookup fails due to a transient connection issue.
      if(/HTTP 404|HTTP 410|not found|expired/i.test(String(error?.message||'')))localStorage.removeItem(key);
      else throw error;
    }
  }
  if(!state){
    state=await json(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
      ...metadata,original_filename:file.name,file_size_bytes:file.size
    })}) as UploadState;
    localStorage.setItem(key,state.id);
  }
  if(file.size>state.maxBytes)throw new Error(`الحد المسموح ${Math.round(state.maxBytes/1048576)} MB`);
  const count=Math.ceil(file.size/state.partBytes);
  const parts=state.parts||{};
  for(let number=1;number<=count;number++){
    if(signal.aborted)throw new Error('تم إلغاء الرفع');
    const start=(number-1)*state.partBytes;
    const blob=file.slice(start,Math.min(file.size,start+state.partBytes));
    if(parts[String(number)]){
      onProgress(Math.round(Math.min(90,(start+blob.size)/file.size*90)),'uploading');
      continue;
    }
    let completed=false;
    for(let attempt=0;attempt<3&&!completed;attempt++){
      try{
        const result=await sendPart(state.id,number,blob,signal,loaded=>{
          onProgress(Math.min(90,Math.round((start+loaded)/file.size*90)),'uploading');
        });
        parts[String(number)]=result.etag;
        completed=true;
      }catch(error:any){
        if(signal.aborted)throw error;
        // The Worker may have stored the part before the response was lost.
        try{
          const latest=await json(`${endpoint}?id=${encodeURIComponent(state.id)}`) as UploadState;
          if(latest.parts?.[String(number)]){parts[String(number)]=latest.parts[String(number)];completed=true;break;}
        }catch{}
        if(attempt===2)throw error;
        await delay(750*Math.pow(2,attempt));
      }
    }
  }
  onProgress(95,'verifying');
  let result:any;
  for(let attempt=0;attempt<4;attempt++){
    try{
      result=await json(`${endpoint}?action=complete&id=${encodeURIComponent(state.id)}`,{method:'POST'});
      break;
    }catch(error){
      const latest=await json(`${endpoint}?id=${encodeURIComponent(state.id)}`).catch(()=>null) as UploadState|null;
      if(latest?.status==='completed'&&latest.resource){result={resource:latest.resource};break;}
      if(attempt===3)throw error;
      await delay(1000*(attempt+1));
    }
  }
  localStorage.removeItem(key);
  onProgress(100,'verifying');
  return result.resource;
}

export async function abortPdf(file:File,metadata:Metadata){
  const key=fingerprint(file,metadata);
  const id=localStorage.getItem(key);
  if(!id)return;
  await json(`${endpoint}?id=${encodeURIComponent(id)}`,{method:'DELETE'}).catch(()=>undefined);
  localStorage.removeItem(key);
}
