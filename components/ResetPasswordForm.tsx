'use client';
import {useState} from 'react';
import PasswordInput from './PasswordInput';

/**
 * Confirms a password reset using the token from the emailed link.
 * The token is read from the query string by the page and passed as a prop;
 * it is never logged or persisted by the client. Responses are generic and
 * never reveal whether the token was valid for a specific account.
 */
export default function ResetPasswordForm({token}:{token:string}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [done,setDone]=useState(false);

  async function submit(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();
    const fd=new FormData(e.currentTarget);
    const password=String(fd.get('password')||'');
    const confirmPassword=String(fd.get('confirmPassword')||'');
    if(password.length<8){setError('كلمة المرور يجب أن تكون 8 أحرف على الأقل.');return;}
    if(password!==confirmPassword){setError('كلمتا المرور غير متطابقتين.');return;}
    setBusy(true);setError('');
    try{
      const r=await fetch('/api/student-auth/password-reset/confirm',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({token,password,confirmPassword})
      });
      const j=await r.json().catch(()=>({}));
      if(r.status===429){setError('محاولات كثيرة. حاول مرة أخرى لاحقًا.');return;}
      if(!r.ok){setError(j.error||'الرابط غير صالح أو منتهي الصلاحية أو مستخدم من قبل.');return;}
      setDone(true);
    }catch{
      setError('تعذر الاتصال بالخادم. تحقق من الشبكة وحاول مرة أخرى.');
    }finally{
      setBusy(false);
    }
  }

  if(!token){
    return <div className="gateway-form">
      <h2>رابط غير صالح</h2>
      <div className="form-error" role="alert">رابط الاستعادة غير مكتمل أو غير صالح. افتح الرابط من بريدك الإلكتروني أو اطلب رابطًا جديدًا.</div>
      <a className="primary-btn" href="/forgot-password">طلب رابط استعادة جديد</a>
    </div>;
  }

  if(done){
    return <div className="gateway-form" aria-live="polite">
      <h2>تم تحديث كلمة المرور</h2>
      <div className="form-success" role="status">تم تعيين كلمة المرور الجديدة بنجاح. يمكنك الآن تسجيل الدخول بها.</div>
      <a className="primary-btn" href="/">الانتقال إلى تسجيل الدخول</a>
    </div>;
  }

  return <form className="gateway-form" onSubmit={submit} aria-busy={busy||undefined} noValidate>
    <h2>تعيين كلمة مرور جديدة</h2>
    <p className="gateway-form-copy">اختر كلمة مرور جديدة لحسابك في بوابة الطلاب.</p>
    <PasswordInput label="كلمة المرور الجديدة" name="password" autoComplete="new-password" placeholder="8 أحرف على الأقل" invalid={Boolean(error)} describedBy={error?'reset-confirm-message':undefined}/>
    <PasswordInput label="تأكيد كلمة المرور" name="confirmPassword" autoComplete="new-password" placeholder="أعد كتابة كلمة المرور" invalid={Boolean(error)} describedBy={error?'reset-confirm-message':undefined}/>
    {error&&<div className="form-error" id="reset-confirm-message" role="alert" aria-live="assertive">{error}</div>}
    <button className="primary-btn" type="submit" disabled={busy}>{busy?'جارٍ حفظ كلمة المرور...':'حفظ كلمة المرور الجديدة'}</button>
  </form>;
}
