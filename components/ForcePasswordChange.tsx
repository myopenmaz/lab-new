'use client';
import {useState} from 'react';
import GatewayShell from './GatewayShell';
import PasswordInput from './PasswordInput';

export default function ForcePasswordChange({displayName,username}:{displayName?:string,username:string}){
  const [msg,setMsg]=useState('');
  const [busy,setBusy]=useState(false);
  async function submit(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();
    const form=e.currentTarget;
    const fd=new FormData(form);
    const password=String(fd.get('password')||'');
    const confirm=String(fd.get('confirm')||'');
    if(password.length<12){setMsg('كلمة المرور يجب أن تكون 12 حرفًا على الأقل.');return;}
    if(password!==confirm){setMsg('كلمتا المرور غير متطابقتين.');return;}
    setBusy(true);setMsg('');
    try{
      const r=await fetch('/api/auth/change-password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password,confirm_password:confirm})});
      const j=await r.json().catch(()=>({}));
      if(!r.ok){setMsg(j.error||'تعذر تغيير كلمة المرور');return;}
      location.href='/admin';
    }catch{
      setMsg('تعذر الاتصال بالخادم. تحقق من الشبكة وحاول مرة أخرى.');
    }finally{
      setBusy(false);
    }
  }
  return <GatewayShell brandTitle="CODE BLUE TEAM" brandSubtitle="Team Portal · Internal Access" note="Code Blue Crew · Team Access Only">
    <form className="password-card" onSubmit={submit} aria-busy={busy||undefined}>
      <h2>أنشئ كلمة مرور جديدة</h2>
      <p>مرحبًا {displayName||username}. هذه هي المرة الأولى التي تسجّل فيها الدخول إلى الحساب؛ لذلك يجب استبدال كلمة المرور المؤقتة بكلمة مرور خاصة بك.</p>
      <PasswordInput label="كلمة المرور الجديدة" name="password" minLength={12} autoComplete="new-password" invalid={Boolean(msg)} describedBy={msg?'force-password-message':undefined}/>
      <PasswordInput label="تأكيد كلمة المرور" name="confirm" minLength={12} autoComplete="new-password" invalid={Boolean(msg)} describedBy={msg?'force-password-message':undefined}/>
      {msg&&<div className="form-error" id="force-password-message" role="alert" aria-live="assertive">{msg}</div>}
      <button className="primary-btn" type="submit" disabled={busy}>{busy?'جارٍ الحفظ...':'حفظ والمتابعة'}</button>
      <small>استخدم 12 حرفًا على الأقل، ويفضل مزيجًا من الحروف والأرقام والرموز.</small>
    </form>
  </GatewayShell>;
}
