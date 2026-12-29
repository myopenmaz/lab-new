'use client';
import {useMemo,useRef,useState} from 'react';
import {RESOURCE_TYPE_LABELS} from '../lib/constants';
import {uploadPdf,abortPdf} from '../lib/client-multipart-upload';

type Row={id:string,file:File,chapter:string,status:'pending'|'uploading'|'verifying'|'done'|'failed'|'cancelled',progress:number,error?:string};

export default function MultiPdfUploader({courses,members,topics,onDone}:{courses:any[],members:any[],topics:any[],onDone?:(r:any)=>void}){
  const [rows,setRows]=useState<Row[]>([]);
  const [busy,setBusy]=useState(false);
  const [msg,setMsg]=useState('');
  const [current,setCurrent]=useState('');
  const [courseId,setCourseId]=useState('');
  const [type,setType]=useState('summary');
  const [contributor,setContributor]=useState('');
  const [commonChapter,setCommonChapter]=useState('');
  const active=useRef<Record<string,AbortController>>({});
  const done=rows.filter(r=>r.status==='done').length;
  const failed=rows.filter(r=>r.status==='failed').length;
  const remaining=useMemo(()=>rows.filter(r=>!['done','cancelled'].includes(r.status)).length,[rows]);
  const overall=rows.length?Math.round(rows.reduce((n,r)=>n+r.progress,0)/rows.length):0;

  function choose(files:FileList|null){
    if(!files)return;
    const pdfs=Array.from(files).filter(f=>f.type==='application/pdf'||f.name.toLowerCase().endsWith('.pdf'));
    setRows(prev=>{
      const existing=new Set(prev.map(x=>`${x.file.name}|${x.file.size}|${x.file.lastModified}`));
      const added=pdfs.filter(file=>!existing.has(`${file.name}|${file.size}|${file.lastModified}`)).map((file,i)=>({id:`${file.name}-${file.size}-${file.lastModified}-${Date.now()}-${i}`,file,chapter:commonChapter,status:'pending' as const,progress:0}));
      return [...prev,...added];
    });
    setMsg(pdfs.length?`تمت إضافة ${pdfs.length} ملف PDF إلى قائمة الانتظار`:'لم يتم اختيار ملفات PDF');
  }
  function patch(id:string,p:Partial<Row>){setRows(x=>x.map(r=>r.id===id?{...r,...p}:r))}
  function remove(id:string){setRows(x=>x.filter(r=>r.id!==id))}
  function cancel(id:string){active.current[id]?.abort()}

  async function one(row:Row){
    patch(row.id,{status:'uploading',progress:0,error:undefined});
    setCurrent(row.file.name);
    const controller=new AbortController();
    active.current[row.id]=controller;
    const metadata={course_id:courseId,type,chapter:row.chapter||commonChapter,contributor_member_id:contributor};
    try{
      const resource=await uploadPdf(row.file,metadata,controller.signal,(progress,phase)=>{
        patch(row.id,{status:phase,progress});
      });
      patch(row.id,{status:'done',progress:100});
      onDone?.(resource);
    }catch(error){
      if(controller.signal.aborted)await abortPdf(row.file,metadata);
      throw error;
    }finally{delete active.current[row.id]}
  }

  async function run(onlyFailed=false){
    if(!courseId||!type){setMsg('اختر المادة ونوع الملف أولًا');return}
    const targets=rows.filter(r=>onlyFailed?r.status==='failed':r.status==='pending'||r.status==='failed'||r.status==='cancelled');
    if(!targets.length){setMsg('لا توجد ملفات بانتظار الرفع');return}
    if(!confirm(`سيتم رفع ${targets.length} ملف إلى R2. متابعة؟`))return;
    setBusy(true);let ok=0,bad=0;
    for(const row of targets){
      try{await one(row);ok++}
      catch(e:any){if(e?.message==='تم إلغاء الرفع')patch(row.id,{status:'cancelled',progress:0});else{patch(row.id,{status:'failed',progress:0,error:e?.message||'فشل الرفع'});bad++}}
    }
    setBusy(false);setCurrent('');setMsg(`اكتمل: ${ok} ناجح${bad?` · ${bad} فشل`:''}`);
  }

  return <div className="admin-form">
    <div className="form-grid">
      <label>المادة<select value={courseId} onChange={e=>setCourseId(e.target.value)} required><option value="">اختر المادة</option>{courses.filter(c=>!c.archived_at).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label>نوع الملف<select value={type} onChange={e=>setType(e.target.value)}>{Object.entries(RESOURCE_TYPE_LABELS).filter(([k])=>k!=='video').map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      <label>المساهم<select value={contributor} onChange={e=>setContributor(e.target.value)}><option value="">الحساب الحالي</option>{members.filter(m=>!m.archived_at).map(m=><option key={m.id} value={m.id}>{m.display_name||m.username}</option>)}</select></label>
      <label>الفصل / الموضوع الافتراضي<input value={commonChapter} onChange={e=>setCommonChapter(e.target.value)} list="multi-topic-list"/><datalist id="multi-topic-list">{topics.map(t=><option key={t.id} value={t.name}/>)}</datalist></label>
    </div>
    {type==='transcript'&&<div className="admin-message">إضافة غلاف CBC التلقائية متوقفة مؤقتًا؛ يُرفع الملف كما هو.</div>}
    <label className="file-picker">إضافة ملفات PDF إلى قائمة الانتظار<input type="file" accept="application/pdf,.pdf" multiple disabled={busy} onChange={e=>{choose(e.target.files);e.currentTarget.value=''}}/></label>
    {rows.length>0&&<div className="import-list upload-queue">
      <div className="upload-queue-summary"><b>{rows.length} ملف · {done} منشور · {failed} فشل · {remaining} متبقي · الإجمالي {overall}%</b><progress value={overall} max={100} aria-label="تقدم قائمة الرفع"/></div>
      {rows.map(r=><div className="upload-queue-row" key={r.id}>
        <div className="upload-queue-main"><b>{r.file.name}</b><small>{(r.file.size/1024/1024).toFixed(2)} MB · {r.status==='done'?'✓ تم التحقق والنشر':r.status==='failed'?`✕ ${r.error}`:r.status==='uploading'?`جارٍ الرفع ${r.progress}%`:r.status==='verifying'?'جارٍ التحقق والتجهيز':r.status==='cancelled'?'تم الإلغاء':'بانتظار الرفع'}</small><div className="upload-progress"><i style={{width:`${r.progress}%`}}/></div></div>
        <input value={r.chapter} disabled={busy||r.status==='done'} placeholder="الفصل / الموضوع" onChange={e=>patch(r.id,{chapter:e.target.value})}/>
        {r.status==='uploading'?<button type="button" className="queue-remove" onClick={()=>cancel(r.id)} aria-label="إلغاء الرفع">×</button>:r.status==='verifying'?null:r.status!=='done'&&<button type="button" className="queue-remove" onClick={()=>remove(r.id)} aria-label="إزالة الملف">×</button>}
      </div>)}
    </div>}
    {busy&&<div className="admin-message">جارٍ رفع: {current}</div>}
    <div className="upload-queue-actions">
      <button type="button" className="admin-primary" disabled={busy||!rows.length} onClick={()=>run(false)}>{busy?'جارٍ الرفع...':'رفع قائمة الانتظار إلى R2'}</button>
      {failed>0&&<button type="button" disabled={busy} onClick={()=>run(true)}>إعادة محاولة الملفات الفاشلة</button>}
      {done>0&&!busy&&<button type="button" onClick={()=>setRows(x=>x.filter(r=>r.status!=='done'))}>إخفاء المكتمل</button>}
      {!busy&&rows.length>0&&<button type="button" onClick={()=>setRows([])}>مسح القائمة</button>}
    </div>
    {msg&&<div className="admin-message">{msg}</div>}
    <p className="admin-hint">الأجزاء تُرفع تباعًا إلى R2 مع إعادة المحاولة واستكمال الرفع بعد تحديث الصفحة.</p>
  </div>;
}
