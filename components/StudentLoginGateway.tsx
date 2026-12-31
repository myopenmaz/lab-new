'use client';
import {useState} from 'react';
import GatewayShell from './GatewayShell';
import PasswordInput from './PasswordInput';

type Mode='login'|'signup';
const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function StudentLoginGateway(){
  const [mode,setMode]=useState<Mode>('login');
  const [busy,setBusy]=useState(false);
  const [msg,setMsg]=useState('');

  async function submit(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();
    setBusy(true);setMsg('');
    const form=e.currentTarget;
    const fd=new FormData(form);
    const email=String(fd.get('email')||'').trim();
    const password=String(fd.get('password')||'');
    if(!emailPattern.test(email)){setBusy(false);setMsg('اكتب بريدًا إلكترونيًا صحيحًا.');return;}
    if(password.length<8){setBusy(false);setMsg('كلمة المرور يجب أن تكون 8 أحرف على الأقل.');return;}
    let payload:Record<string,FormDataEntryValue|null>={email,password};
    if(mode==='signup'){
      const name=String(fd.get('name')||'').trim();
      const confirm=String(fd.get('confirm_password')||'');
      if(name.length<2){setBusy(false);setMsg('اكتب اسمًا صحيحًا.');return;}
      if(password!==confirm){setBusy(false);setMsg('كلمتا المرور غير متطابقتين.');return;}
      payload={name,email,password};
    }
    try{
      const r=await fetch(`/api/student-auth/${mode==='signup'?'signup':'login'}`,{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify(payload)
      });
      const j=await r.json().catch(()=>({}));
      if(!r.ok){setMsg(j.error||'تعذر إكمال العملية. حاول مرة أخرى.');return;}
      location.href='/library';
    }catch{
      setMsg('تعذر الاتصال بالخادم. تحقق من الشبكة وحاول مرة أخرى.');
    }finally{
      setBusy(false);
    }
  }

  function choose(next:Mode){setMode(next);setMsg('');}

  return <GatewayShell brandTitle="CODE BLUE LIBRARY" brandSubtitle="Student Portal · By Students · For Students" switchHref="/team" switchLabel="هل أنت عضو في فريق Code Blue؟ الدخول إلى بوابة الأعضاء ←" note="Code Blue Crew Nursing Team · Academic Library">
    <div className="student-login">
      <h2>بوابة الطلاب 💙</h2>
      <p id="student-login-desc">ادخل إلى المكتبة باستخدام بريدك الإلكتروني وكلمة المرور.</p>
      <div className="student-auth-tabs" role="tablist" aria-label="اختيار نموذج الحساب">
        <button type="button" role="tab" id="student-tab-login" aria-selected={mode==='login'} aria-controls="student-panel-login" className={mode==='login'?'active':''} onClick={()=>choose('login')}>تسجيل الدخول</button>
        <button type="button" role="tab" id="student-tab-signup" aria-selected={mode==='signup'} aria-controls="student-panel-signup" className={mode==='signup'?'active':''} onClick={()=>choose('signup')}>إنشاء حساب</button>
      </div>
      <form className="student-email-form" role="tabpanel" id={mode==='login'?'student-panel-login':'student-panel-signup'} aria-labelledby={mode==='login'?'student-tab-login':'student-tab-signup'} aria-describedby="student-login-desc" aria-busy={busy||undefined} onSubmit={submit} noValidate>
        {mode==='signup'&&<div className="field-group"><label className="field-label" htmlFor="student-name">الاسم</label><input id="student-name" name="name" type="text" autoComplete="name" required minLength={2} maxLength={80} placeholder="اسم الطالب"/></div>}
        <div className="field-group"><label className="field-label" htmlFor="student-email">البريد الإلكتروني</label><input id="student-email" name="email" type="email" autoCapitalize="none" autoComplete="email" required maxLength={254} placeholder="name@example.com" dir="ltr"/></div>
        <PasswordInput label="كلمة المرور" name="password" autoComplete={mode==='signup'?'new-password':'current-password'} placeholder="8 أحرف على الأقل" invalid={Boolean(msg)} describedBy={msg?'student-auth-message':undefined}/>
        {mode==='signup'&&<PasswordInput label="تأكيد كلمة المرور" name="confirm_password" autoComplete="new-password" placeholder="أعد كتابة كلمة المرور" invalid={Boolean(msg)} describedBy={msg?'student-auth-message':undefined}/>}
        {msg&&<div className="form-error" id="student-auth-message" role="alert" aria-live="assertive">{msg}</div>}
        {mode==='login'&&<a className="forgot-link" href="/forgot-password">نسيت كلمة المرور؟</a>}
        <button className="primary-btn" type="submit" disabled={busy}>{busy?(mode==='signup'?'جارٍ إنشاء الحساب...':'جارٍ تسجيل الدخول...'):mode==='signup'?'إنشاء الحساب':'تسجيل الدخول'}</button>
      </form>
      {mode==='signup'&&<div className="student-auth-hint">تُحفظ كلمة المرور مشفّرة داخل قاعدة بيانات المنصة ولا تظهر لأي عضو من الفريق.</div>}
    </div>
  </GatewayShell>;
}
