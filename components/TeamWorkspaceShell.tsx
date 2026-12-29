'use client';

import {useEffect,useState,type FormEvent,type ReactNode} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import Icon from './Icon';
import LogoutButton from './LogoutButton';
import {ROLE_LABELS} from '../lib/roles';
import {teamNavigation} from '../lib/team-navigation';
import './team-workspace.css';

type Member={role:string;display_name?:string|null;username:string;member_code?:string|null};

export default function TeamWorkspaceShell({member,active,onSelect,children}:{
 member:Member;active:string;onSelect?:(key:string)=>void;children:ReactNode
}){
 const [menuOpen,setMenuOpen]=useState(false);
 const [query,setQuery]=useState('');
 const router=useRouter();
 const navigation=teamNavigation(member.role);
 useEffect(()=>{
  if(!menuOpen)return;
  const close=(event:KeyboardEvent)=>{if(event.key==='Escape')setMenuOpen(false)};
  window.addEventListener('keydown',close);
  return()=>window.removeEventListener('keydown',close);
 },[menuOpen]);
 function search(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  const value=query.trim();
  if(value)router.push('/team/materials?q='+encodeURIComponent(value));
  setMenuOpen(false);
 }
 return <div className="team-workspace" dir="rtl">
  {menuOpen&&<button type="button" className="team-workspace-scrim" aria-label="إغلاق قائمة الفريق" onClick={()=>setMenuOpen(false)}/>}
  <aside id="team-workspace-nav" className={'team-workspace-sidebar'+(menuOpen?' is-open':'')} aria-label="قائمة الفريق">
   <div className="team-workspace-brand">
    <Image src="/code-blue-logo.jpg" alt="Code Blue Crew Nursing Team" width={82} height={82} priority/>
    <span>مساحة الفريق<small>Code Blue Crew</small></span>
    <button type="button" className="team-workspace-close" onClick={()=>setMenuOpen(false)} aria-label="إغلاق القائمة">×</button>
   </div>
   <nav aria-label="أقسام مساحة الفريق">
    {(['workspace','library','management'] as const).map(group=>{
     const visible=navigation.filter(item=>item.group===group);
     if(!visible.length)return null;
     return <div key={group} className="team-workspace-nav-group">
      <span className="team-workspace-nav-title">{group==='workspace'?'مساحتي':group==='library'?'المكتبة':'الإدارة والأدوات'}</span>
      {visible.map(item=><Link key={item.key} href={item.href} className={active===item.key?'is-active':''} aria-current={active===item.key?'page':undefined} onClick={event=>{
       if(onSelect&&item.href.startsWith('/admin?tab=')){event.preventDefault();onSelect(item.key)}
       setMenuOpen(false);
      }}><Icon name={item.icon} size={19}/><span>{item.label}</span></Link>)}
     </div>;
    })}
   </nav>
   <div className="team-workspace-sidebar-footer"><p>نشارك المعرفة، وننمو معًا.</p><LogoutButton team/></div>
  </aside>
  <div className="team-workspace-main">
   <header className="team-workspace-topbar">
    <button type="button" className="team-workspace-menu" aria-controls="team-workspace-nav" aria-expanded={menuOpen} aria-label="فتح قائمة الفريق" onClick={()=>setMenuOpen(true)}><Icon name="menu"/></button>
    <form onSubmit={search} role="search"><Icon name="search" size={19}/><input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="ابحث في ملفات الفريق..." aria-label="بحث في ملفات الفريق"/><button type="submit">بحث</button></form>
    <div className="team-workspace-account"><span className="team-workspace-avatar" aria-hidden="true">{(member.display_name||member.username).trim().slice(0,1)}</span><span><b>{member.display_name||member.username}</b><small>{ROLE_LABELS[member.role]||member.role}</small></span></div>
   </header>
   <main className="team-workspace-content" id="team-workspace-content">{children}</main>
  </div>
 </div>;
}
