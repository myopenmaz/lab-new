'use client';
import {useId,useState} from 'react';

/**
 * Shared labelled password field with an accessible visibility toggle.
 * Used by the student/team gateways, forced password change and reset flow.
 */
export default function PasswordInput({label,name,autoComplete,minLength=8,maxLength=128,required=true,placeholder,autoCapitalize='none',autoCorrect='off',spellCheck=false,invalid,describedBy}:{
  label:string;
  name:string;
  autoComplete:string;
  minLength?:number;
  maxLength?:number;
  required?:boolean;
  placeholder?:string;
  autoCapitalize?:string;
  autoCorrect?:string;
  spellCheck?:boolean;
  invalid?:boolean;
  describedBy?:string;
}){
  const [visible,setVisible]=useState(false);
  const id=useId();
  return <div className="field-group">
    <label className="field-label" htmlFor={id}>{label}</label>
    <span className="password-input-wrap">
      <input id={id} name={name} type={visible?'text':'password'} autoComplete={autoComplete} autoCapitalize={autoCapitalize} autoCorrect={autoCorrect} spellCheck={spellCheck} required={required} minLength={minLength} maxLength={maxLength} placeholder={placeholder} aria-invalid={invalid||undefined} aria-describedby={describedBy}/>
      <button type="button" className="password-toggle" onClick={()=>setVisible(v=>!v)} aria-pressed={visible} aria-label={visible?'إخفاء كلمة المرور':'إظهار كلمة المرور'}>{visible?'إخفاء':'إظهار'}</button>
    </span>
  </div>;
}
