'use client';
import {useState} from 'react';
import Icon from './Icon';

function TrainingCard({t}:{t:any}){
  return <article className="training-card">
    <div className="training-cover" style={t.image_url?{backgroundImage:`linear-gradient(90deg,rgba(4,49,114,.90),rgba(4,49,114,.48)),url(${t.image_url})`}:undefined}>
      <div>
        <em className={t.registration_status==='active'?'open':t.registration_status==='coming_soon'?'soon':'closed'}>{t.registration_status==='active'?'التسجيل متاح الآن':t.registration_status==='coming_soon'?'قريبًا':'انتهى التسجيل'}</em>
        <h2>{t.title}</h2>
        {t.description&&<p>{t.description}</p>}
        {t.starts_at&&<small><Icon name="clock" size={16}/>{new Date(t.starts_at).toLocaleDateString('ar-JO')}</small>}
        {t.registration_status==='active'&&t.registration_url?<a href={t.registration_url} target="_blank" rel="noreferrer">سجّل الآن <Icon name="arrow" size={18}/></a>:<button disabled>{t.registration_status==='coming_soon'?'سيُتاح التسجيل قريبًا':'التسجيل غير متاح'}</button>}
      </div>
    </div>
  </article>;
}

export default function TrainingBrowser({items}:{items:any[]}){
  const [tab,setTab]=useState<'current'|'past'>('current');
  const current=items.filter(x=>x.registration_status!=='closed');
  const past=items.filter(x=>x.registration_status==='closed');
  const list=tab==='current'?current:past;
  return <>
    <div className="training-tabs" role="tablist">
      <button className={tab==='current'?'active':''} onClick={()=>setTab('current')}>الدورات الحالية</button>
      <button className={tab==='past'?'active':''} onClick={()=>setTab('past')}>الدورات السابقة</button>
    </div>
    <div className="training-list">
      {list.map((t:any)=><TrainingCard key={t.id} t={t}/>)}
      {!list.length&&<div className="empty-state"><Icon name="cap" size={42}/><b>{tab==='current'?'لا توجد دورات متاحة حاليًا':'لا توجد دورات سابقة بعد'}</b><p>{tab==='current'?'ستظهر أي دورة جديدة هنا مباشرةً.':'ستبقى الدورات التي انتهى التسجيل فيها محفوظة هنا للرجوع إليها.'}</p></div>}
    </div>
  </>;
}
