'use client';
import {useState} from 'react';
import Image from 'next/image';

export default function TeamLoginGateway(){
  const [msg,setMsg]=useState('');
  const [busy,setBusy]=useState(false);
  async function login(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();setBusy(true);setMsg('');
    const fd=new FormData(e.currentTarget);
    const r=await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:fd.get('username'),password:fd.get('password')})});
    const j=await r.json().catch(()=>({}));setBusy(false);
    if(!r.ok){setMsg(j.error||'بيانات الدخول غير صحيحة');return;}
    location.href='/admin';
  }
  return <div className="gateway-page"><div className="gateway-card">
    <Image src="/code-blue-logo.jpg" alt="Code Blue Crew" width={112} height={112} priority/>
    <div className="gateway-brand"><h1>CODE BLUE TEAM</h1><p>Team Portal · Internal Access</p></div>
    <form className="team-login" onSubmit={login}>
      <h2>بوابة أعضاء الفريق</h2>
      <label>اسم المستخدم<input name="username" autoCapitalize="none" autoComplete="username" required placeholder="cbc0001"/></label>
      <label>كلمة المرور<input name="password" type="password" autoComplete="current-password" required placeholder="••••••••••"/></label>
      {msg&&<div className="form-error">{msg}</div>}
      <button className="primary-btn" disabled={busy}>{busy?'جارٍ تسجيل الدخول...':'تسجيل الدخول'}</button>
    </form>
    <a className="portal-switch-link" href="/">العودة إلى بوابة الطلاب ←</a>
    <div className="gateway-note">Code Blue Crew · Team Access Only</div>
  </div></div>;
}
