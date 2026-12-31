'use client';
import {useState} from 'react';
import GatewayShell from './GatewayShell';
import PasswordInput from './PasswordInput';

export default function TeamLoginGateway(){
  const [msg,setMsg]=useState('');
  const [busy,setBusy]=useState(false);
  async function login(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();setBusy(true);setMsg('');
    const fd=new FormData(e.currentTarget);
    try{
      const r=await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:fd.get('username'),password:fd.get('password')})});
      const j=await r.json().catch(()=>({}));
      if(!r.ok){setMsg(j.error||'بيانات الدخول غير صحيحة');return;}
      location.href='/admin';
    }catch{
      setMsg('تعذر الاتصال بالخادم. تحقق من الشبكة وحاول مرة أخرى.');
    }finally{
      setBusy(false);
    }
  }
  return <GatewayShell brandTitle="CODE BLUE TEAM" brandSubtitle="Team Portal · Internal Access" switchHref="/" switchLabel="العودة إلى بوابة الطلاب ←" note="Code Blue Crew · Team Access Only">
    <form className="team-login" onSubmit={login} aria-busy={busy||undefined}>
      <h2>بوابة أعضاء الفريق</h2>
      <div className="field-group"><label className="field-label" htmlFor="team-username">اسم المستخدم</label><input id="team-username" name="username" autoCapitalize="none" autoComplete="username" required placeholder="cbc0001" dir="ltr"/></div>
      <PasswordInput label="كلمة المرور" name="password" autoComplete="current-password" placeholder="••••••••••" invalid={Boolean(msg)} describedBy={msg?'team-login-message':undefined}/>
      {msg&&<div className="form-error" id="team-login-message" role="alert" aria-live="assertive">{msg}</div>}
      <a className="forgot-link" href="/forgot-password?portal=team">نسيت كلمة المرور؟</a>
      <button className="primary-btn" type="submit" disabled={busy}>{busy?'جارٍ تسجيل الدخول...':'تسجيل الدخول'}</button>
    </form>
  </GatewayShell>;
}
