'use client';
import {useEffect,useMemo,useState} from 'react';
import TeamMaterialRow from './TeamMaterialRow';

export default function TeamMaterialFilters({resources,initialQuery=''}:{resources:any[];initialQuery?:string}){
 const [q,setQ]=useState(initialQuery),[course,setCourse]=useState(''),[type,setType]=useState('');
 useEffect(()=>setQ(initialQuery),[initialQuery]);
 const list=useMemo(()=>resources.filter(r=>(!course||r.course_id===course)&&(!type||r.type===type)&&(!q||`${r.original_filename} ${r.course_name} ${r.chapter||''} ${r.contributor_name||''} ${r.uploader_name}`.toLocaleLowerCase().includes(q.toLocaleLowerCase()))),[resources,q,course,type]);
 return <><div className="team-library-filters">
  <label>بحث<input type="search" value={q} onChange={e=>setQ(e.target.value)} placeholder="العنوان، الفصل، المساهم أو الرافع"/></label>
  <label>المادة<select value={course} onChange={e=>setCourse(e.target.value)}><option value="">كل المواد</option>{Array.from(new Map(resources.map(r=>[r.course_id,r.course_name])).entries()).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
  <label>النوع<select value={type} onChange={e=>setType(e.target.value)}><option value="">كل الأنواع</option>{Array.from(new Map(resources.map(r=>[r.type,r.type_label])).entries()).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
 </div><p role="status">{list.length} ملف منشور</p><div className="team-library-list">{list.map(r=><TeamMaterialRow key={r.id} item={r}/>)}{!list.length&&<p className="team-home-muted">لا توجد ملفات تطابق البحث. جرّب مادة أخرى أو عبارة أقصر.</p>}</div></>;
}
