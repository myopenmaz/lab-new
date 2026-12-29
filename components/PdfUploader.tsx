'use client';
import {useRef,useState} from 'react';
import {RESOURCE_TYPE_LABELS} from '../lib/constants';
import {uploadPdf} from '../lib/client-multipart-upload';

export default function PdfUploader({courses,members,topics,onDone}:{courses:any[],members:any[],topics:any[],onDone?:(r:any)=>void}){
  const [busy,setBusy]=useState(false),[progress,setProgress]=useState(0),[msg,setMsg]=useState('');
  const controller=useRef<AbortController|null>(null);
  async function submit(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();
    const form=e.currentTarget;
    const fd=new FormData(form);
    const file=fd.get('file');
    if(!(file instanceof File)||!file.name.toLowerCase().endsWith('.pdf')){setMsg('اختر ملف PDF.');return}
    try{
      setBusy(true);setProgress(0);setMsg('رفع الملف إلى Cloudflare R2...');
      controller.current=new AbortController();
      const resource=await uploadPdf(file,{
        course_id:String(fd.get('course_id')||''),type:String(fd.get('type')||''),
        chapter:String(fd.get('chapter')||''),
        contributor_member_id:String(fd.get('contributor_member_id')||'')
      },controller.current.signal,p=>setProgress(p));
      setMsg('تم رفع الملف ونشره ✓');form.reset();onDone?.(resource);
    }catch(error:any){setMsg(error?.message||'فشل رفع الملف');setProgress(0)}
    finally{controller.current=null;setBusy(false)}
  }
  return <form className="admin-form" onSubmit={submit}>
    <div className="form-grid">
      <label>المادة<select name="course_id" required><option value="">اختر المادة</option>{courses.filter(c=>!c.archived_at).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label>نوع الملف<select name="type" required>{Object.entries(RESOURCE_TYPE_LABELS).filter(([k])=>k!=='video').map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      <label>الفصل / الموضوع<input name="chapter" list="topic-list"/><datalist id="topic-list">{topics.map(t=><option key={t.id} value={t.name}/>)}</datalist></label>
      <label>المساهم<select name="contributor_member_id">{members.filter(m=>!m.archived_at).map(m=><option key={m.id} value={m.id}>{m.display_name||m.username}</option>)}</select></label>
    </div>
    <label className="file-picker">PDF<input name="file" type="file" accept="application/pdf,.pdf" required/></label>
    <p className="admin-hint">التفريغات الجديدة يضاف لها غلاف CBC وصفحة النهاية تلقائيًا بعد اكتمال الرفع والتحقق، مع بقاء الرفع قابلًا للاستكمال بعد انقطاع الاتصال.</p>
    {busy&&<div className="progress"><i style={{width:`${progress}%`}}/><span>{progress}%</span></div>}
    <button className="admin-primary" disabled={busy}>{busy?'جارٍ الرفع...':'رفع ونشر PDF'}</button>
    {msg&&<div className={msg.includes('✓')?'admin-success':'admin-message'}>{msg}</div>}
  </form>;
}
