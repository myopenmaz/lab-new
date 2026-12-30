'use client';
import Image from 'next/image';
import {useState} from 'react';

type Mode='login'|'signup';

export default function StudentLoginGateway(){
  const [mode,setMode]=useState<Mode>('login');
  const [busy,setBusy]=useState(false);
  const [msg,setMsg]=useState('');
  const [success,setSuccess]=useState(false);

  async function submit(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();
    setBusy(true);setMsg('');setSuccess(false);
    const fd=new FormData(e.currentTarget);
    const password=String(fd.get('password')||'');
    if(mode==='signup'){
      const confirm=String(fd.get('confirm_password')||'');
      if(password!==confirm){setBusy(false);setMsg('كلمتا المرور غير متطابقتين.');return;}
    }
    const payload=mode==='signup'
      ?{name:fd.get('name'),email:fd.get('email'),password}
      :{email:fd.get('email'),password};
    const r=await fetch(`/api/student-auth/${mode==='signup'?'signup':'login'}`,{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify(payload)
    });
    const j=await r.json().catch(()=>({}));
    setBusy(false);
    if(!r.ok){setMsg(j.error||'تعذر إكمال العملية. حاول مرة أخرى.');return;}
    if(j.requiresEmailConfirmation){
      setSuccess(true);
      setMsg('تم إنشاء الحساب. تحقق من بريدك الإلكتروني ثم سجّل الدخول.');
      setMode('login');
      return;
    }
    location.href='/library';
  }

  function choose(next:Mode){setMode(next);setMsg('');setSuccess(false);}

  return <div className="gateway-page"><div className="gateway-card">
    <Image src="/code-blue-logo.jpg" alt="Code Blue Crew" width={112} height={112} priority/>
    <div className="gateway-brand"><h1>CODE BLUE LIBRARY</h1><p>Student Portal · By Students · For Students</p></div>
    <div className="student-login">
      <h2>بوابة الطلاب 💙</h2>
      <p>ادخل إلى المكتبة باستخدام بريدك الإلكتروني وكلمة المرور.</p>
      <div className="student-auth-tabs">
        <button type="button" className={mode==='login'?'active':''} onClick={()=>choose('login')}>تسجيل الدخول</button>
        <button type="button" className={mode==='signup'?'active':''} onClick={()=>choose('signup')}>إنشاء حساب</button>
      </div>
      <form className="student-email-form" onSubmit={submit}>
        {mode==='signup'&&<label>الاسم<input name="name" type="text" autoComplete="name" required minLength={2} maxLength={80} placeholder="اسم الطالب"/></label>}
        <label>البريد الإلكتروني<input name="email" type="email" autoCapitalize="none" autoComplete="email" required maxLength={254} placeholder="name@example.com"/></label>
        <label>كلمة المرور<input name="password" type="password" autoComplete={mode==='signup'?'new-password':'current-password'} required minLength={8} maxLength={128} placeholder="8 أحرف على الأقل"/></label>
        {mode==='signup'&&<label>تأكيد كلمة المرور<input name="confirm_password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} placeholder="أعد كتابة كلمة المرور"/></label>}
        {msg&&<div className={success?'form-success':'form-error'}>{msg}</div>}
        <button className="primary-btn" disabled={busy}>{busy?'جارٍ التنفيذ...':mode==='signup'?'إنشاء الحساب':'تسجيل الدخول'}</button>
      </form>
      {mode==='signup'&&<div className="student-auth-hint">تُحفظ كلمة المرور مشفّرة داخل قاعدة بيانات المنصة ولا تظهر لأي عضو من الفريق.</div>}
    </div>
    <a className="portal-switch-link" href="/team">هل أنت عضو في فريق Code Blue؟ الدخول إلى بوابة الأعضاء ←</a>
    <div className="gateway-note">Code Blue Crew Nursing Team · Academic Library</div>
  </div></div>;
}
