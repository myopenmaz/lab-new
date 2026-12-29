'use client';

import {useState} from 'react';
import {useRouter} from 'next/navigation';
import Icon from './Icon';

export default function NotificationList({initial}:{initial:any[]}){
  const [items,setItems]=useState(initial);
  const [pending,setPending]=useState<string|null>(null);
  const [error,setError]=useState('');
  const router=useRouter();

  async function update(body:{id?:string;all?:boolean}){
    const response=await fetch('/api/student/notifications',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    if(!response.ok)throw new Error(`CBC notification update failed (${response.status})`);
  }
  async function mark(notification:any){
    if(pending)return;
    setError('');setPending(notification.id);
    try{
      if(!notification.read_at){await update({id:notification.id});setItems(current=>current.map(item=>item.id===notification.id?{...item,read_at:new Date().toISOString()}:item));}
      if(typeof notification.href==='string'&&notification.href.startsWith('/')&&!notification.href.startsWith('//'))router.push(notification.href);
    }catch(cause){console.error('CBC Student notification failed',{id:notification.id,message:cause instanceof Error?cause.message:'Unknown'});setError('تعذّر تحديث الإشعار. حاول مرة أخرى.');}
    finally{setPending(null);}
  }
  async function all(){
    if(pending)return;
    setError('');setPending('all');
    try{await update({all:true});setItems(current=>current.map(item=>({...item,read_at:item.read_at||new Date().toISOString()})));}
    catch(cause){console.error('CBC Student notifications update failed',cause);setError('تعذّر تحديث الإشعارات. حاول مرة أخرى.');}
    finally{setPending(null);}
  }
  return <><div className="section-heading"><h2>الإشعارات</h2>{items.some(item=>!item.read_at)&&<button type="button" className="text-btn" disabled={!!pending} onClick={all}>{pending==='all'?'جارٍ التحديث…':'تحديد الكل كمقروء'}</button>}</div>
    {error&&<p className="student-inline-error" role="alert">{error}</p>}
    <div className="notification-list">{items.map(notification=><button key={notification.id} type="button" disabled={!!pending} onClick={()=>mark(notification)} className={`notification-card ${!notification.read_at?'unread':''}`}>
      <span className="notification-icon"><Icon name={notification.kind==='video'?'play':'bell'}/></span>
      <span><b>{notification.title}</b>{notification.body&&<small>{notification.body}</small>}<em>{new Date(notification.created_at).toLocaleDateString('ar-JO')}</em></span>
    </button>)}{!items.length&&<div className="empty-state"><Icon name="bell" size={36}/><b>لا توجد إشعارات بعد</b><p>تابع مساقًا، وستظهر تحديثاته الجديدة هنا.</p></div>}</div>
  </>;
}
