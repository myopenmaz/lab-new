'use client';
import Link from 'next/link';
import {useState} from 'react';
import {requestDeleteCode} from '../lib/delete-confirmation';

export default function TeamMaterialActions({resourceId,canEdit,canDelete}:{resourceId:string;canEdit:boolean;canDelete:boolean}){
 const [busy,setBusy]=useState<'delete'|'replace'|''>(''),[error,setError]=useState('');
 async function remove(){
  const code=requestDeleteCode('هذا الملف');if(!code)return;
  setBusy('delete');setError('');
  try{
   const r=await fetch(`/api/admin/resources/${resourceId}`,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:code})});
   const j=await r.json().catch(()=>({}));
   if(!r.ok)throw new Error(j.error||'تعذر حذف الملف');
   window.location.href='/team/materials';
  }catch(e:any){setError(e.message||'تعذر حذف الملف');setBusy('')}
 }
 async function replace(file:File){
  if(!confirm(`استبدال الملف الحالي بـ «${file.name}»؟ سيتم الاحتفاظ بالملف الحالي إذا فشل الاستبدال.`))return;
  setBusy('replace');setError('');
  try{
   const fd=new FormData();fd.set('file',file);
   const r=await fetch(`/api/admin/resources/${resourceId}/replace`,{method:'POST',body:fd});
   const j=await r.json().catch(()=>({}));
   if(!r.ok)throw new Error(j.error||'تعذر استبدال الملف');
   window.location.reload();
  }catch(e:any){setError(e.message||'تعذر استبدال الملف');setBusy('')}
 }
 return <div className="team-material-actions">
  {canEdit&&<Link href={`/admin?tab=content&resource=${resourceId}`}>تعديل البيانات</Link>}
  {canEdit&&<label className="team-replace-action">استبدال PDF<input type="file" accept="application/pdf,.pdf" disabled={!!busy} onChange={e=>{const file=e.currentTarget.files?.[0];if(file)replace(file);e.currentTarget.value=''}}/></label>}
  {canDelete&&<button type="button" disabled={!!busy} onClick={remove}>{busy==='delete'?'جارٍ الحذف...':'حذف الملف'}</button>}
  {busy==='replace'&&<span>جارٍ استبدال الملف...</span>}
  {error&&<span role="alert">{error}</span>}
 </div>;
}
