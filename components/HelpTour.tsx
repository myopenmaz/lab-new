'use client';

import {useEffect,useState} from 'react';
import Icon from './Icon';

const STEPS=[
  {icon:'search',title:'ابحث بسرعة',text:'استخدم البحث للوصول إلى الملفات والمواد والمساهمين دون الحاجة إلى تصفح المكتبة كاملة.'},
  {icon:'book',title:'اختر موادك',text:'أضف المواد التي تدرسها إلى My Library لتبقى ملفاتها وتحديثاتها في مكان واحد.'},
  {icon:'bookmark',title:'احفظ ما تحتاجه',text:'يمكنك حفظ أي ملف للرجوع إليه لاحقًا من قسم Saved داخل My Library.'},
  {icon:'bell',title:'تابع التحديثات',text:'عند متابعة مادة، تظهر لك إشعارات بالمحتوى الجديد الذي يضاف إليها.'},
  {icon:'user',title:'تعرّف إلى المساهمين',text:'اضغط اسم المساهم في صفحة الملف لعرض صفحته وجميع المواد والملفات التي ساهم بها.'}
];

export default function HelpTour({studentId}:{studentId:string}){
  const [open,setOpen]=useState(false);
  const [step,setStep]=useState(0);
  const key=`cbc_help_tour_v1_${studentId}`;

  useEffect(()=>{
    const manual=()=>{setStep(0);setOpen(true)};
    window.addEventListener('cbc:open-help-tour',manual);
    try{
      if(!localStorage.getItem(key)){
        const timer=window.setTimeout(()=>setOpen(true),550);
        return ()=>{window.clearTimeout(timer);window.removeEventListener('cbc:open-help-tour',manual)};
      }
    }catch{}
    return ()=>window.removeEventListener('cbc:open-help-tour',manual);
  },[key]);

  if(!open) return null;
  const current=STEPS[step];
  const finish=()=>{
    try{localStorage.setItem(key,'1')}catch{}
    setOpen(false);
  };

  return <div className="tour-backdrop" role="dialog" aria-modal="true" aria-label="دليل استخدام المكتبة">
    <section className="tour-card">
      <div className="tour-progress" aria-label={`الخطوة ${step+1} من ${STEPS.length}`}>{STEPS.map((_,i)=><i key={i} className={i<=step?'active':''}/>)}</div>
      <div className="tour-icon"><Icon name={current.icon} size={34}/></div>
      <small>دليل استخدام Code Blue Library</small>
      <h2>{current.title}</h2>
      <p>{current.text}</p>
      <div className="tour-actions">
        {step<STEPS.length-1?<button className="tour-primary" onClick={()=>setStep(s=>s+1)}>التالي</button>:<button className="tour-primary" onClick={finish}>ابدأ استخدام المكتبة</button>}
        {step>0?<button className="tour-secondary" onClick={()=>setStep(s=>s-1)}>السابق</button>:<button className="tour-secondary" onClick={finish}>تخطي</button>}
      </div>
    </section>
  </div>;
}
