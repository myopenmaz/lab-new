'use client';
import {useState} from 'react';

const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Forgot-password content for both portals.
 * - Student portal: request a password-reset email via the backend endpoint.
 *   The response is always generic and never reveals whether the email exists.
 * - Team portal: admin accounts carry no email address, so self-service reset
 *   is not available; the member must ask the Primary Admin for a reset.
 */
export default function ForgotPasswordForm({portal='student'}:{portal?:'student'|'team'}){
  const [busy,setBusy]=useState(false);
  const [msg,setMsg]=useState('');
  const [error,setError]=useState('');
  const [done,setDone]=useState(false);

  if(portal==='team'){
    return <div className="gateway-form">
      <h2>استعادة كلمة المرور — بوابة الأعضاء</h2>
      <p className="gateway-form-copy">حسابات أعضاء الفريق لا ترتبط ببريد إلكتروني للاستعادة الذاتية، لذلك لا يمكن إرسال رابط استعادة تلقائيًا.</p>
      <p className="gateway-form-copy">إذا نسيت كلمة المرور، تواصل مع المسؤول الرئيسي (Primary Admin) لإعادة تعيينها. ستحصل على كلمة مرور مؤقتة ويجب تغييرها عند أول دخول.</p>
      <div className="form-hint">إذا كنت المسؤول الرئيسي نفسه، استخدم لوحة الإدارة أو تواصل مع مطوّر المنصة لإعادة التعيين.</div>
      <a className="primary-btn" href="/team">العودة إلى بوابة الأعضاء</a>
    </div>;
  }

  async function submit(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();
    setBusy(true);setMsg('');setError('');
    const fd=new FormData(e.currentTarget);
    const email=String(fd.get('email')||'').trim().toLowerCase();
    if(!emailPattern.test(email)){setBusy(false);setError('اكتب بريدًا إلكترونيًا صحيحًا.');return;}
    try{
      const r=await fetch('/api/student-auth/password-reset/request',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({email})
      });
      const j=await r.json().catch(()=>({}));
      if(r.status===429){setError('محاولات كثيرة. حاول مرة أخرى لاحقًا.');return;}
      if(!r.ok){setError(j.error||'تعذر إرسال طلب الاستعادة. حاول مرة أخرى.');return;}
      setDone(true);
      setMsg('إذا كان البريد مسجلاً فسيتم إرسال رابط الاستعادة عند توفر خدمة البريد. تحقق من بريدك الوارد وملف الرسائل غير المرغوبة.');
    }catch{
      setError('تعذر الاتصال بالخادم. تحقق من الشبكة وحاول مرة أخرى.');
    }finally{
      setBusy(false);
    }
  }

  if(done){
    return <div className="gateway-form" aria-live="polite">
      <h2>تحقق من بريدك</h2>
      <div className="form-success" role="status">{msg}</div>
      <p className="gateway-form-copy">إذا لم يصلك البريد أو كانت خدمة البريد غير مفعّلة حاليًا، تواصل مع إدارة المكتبة لإعادة تعيين كلمة المرور.</p>
      <a className="primary-btn" href="/">العودة إلى تسجيل الدخول</a>
    </div>;
  }

  return <form className="gateway-form" onSubmit={submit} aria-busy={busy||undefined} noValidate>
    <h2>نسيت كلمة المرور؟</h2>
    <p className="gateway-form-copy">أدخل بريدك الإلكتروني المسجل في بوابة الطلاب وسنرسل لك رابطًا لتعيين كلمة مرور جديدة.</p>
    <div className="field-group"><label className="field-label" htmlFor="reset-request-email">البريد الإلكتروني</label><input id="reset-request-email" name="email" type="email" autoCapitalize="none" autoComplete="email" required maxLength={254} placeholder="name@example.com" dir="ltr" aria-invalid={Boolean(error)||undefined} aria-describedby={error?'reset-request-message':undefined}/></div>
    {error&&<div className="form-error" id="reset-request-message" role="alert" aria-live="assertive">{error}</div>}
    <button className="primary-btn" type="submit" disabled={busy}>{busy?'جارٍ إرسال الطلب...':'إرسال رابط الاستعادة'}</button>
    <p className="gateway-form-copy small">لا تُفصح هذه الصفحة عمّا إذا كان البريد مسجلاً أم لا. إذا كانت خدمة البريد غير متاحة حاليًا فسيتواصل معك فريق المكتبة يدويًا.</p>
  </form>;
}
