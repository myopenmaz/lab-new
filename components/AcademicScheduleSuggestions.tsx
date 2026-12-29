'use client';
import {useEffect,useState,type FormEvent} from 'react';
import curriculum from '../data/aabu_nursing_curriculum_rules_2024_2025.json';
import snapshot from '../data/aabu_gazette_curriculum_verified_subset.json';
import {suggestSchedules,type Day,type ScheduleOption,type SchedulePreferences,type SuggestionResult} from '../lib/schedule-suggestions';
import type {AcademicCourse,Track} from '../lib/academic-planner';
import type {AcademicProgress} from '../lib/academic-progress';
import type {GazetteParseResult} from '../lib/gazette-parser';
import './academic-schedule-suggestions.css';

const courses=curriculum.courses as AcademicCourse[];
const dayLabels:Record<Day,string>={0:'السبت',1:'الأحد',2:'الاثنين',3:'الثلاثاء',4:'الأربعاء',5:'الخميس'};
function semesterOf(term:string){return /الصيف/.test(term)?'summer':/الثاني/.test(term)?'second':/الأول|الاول/.test(term)?'first':null}
function timeLabel(minutes:number){return `${String(Math.floor(minutes/60)).padStart(2,'0')}.${String(minutes%60).padStart(2,'0')}`}
function UniversitySchedule({option,index,source}:{option:ScheduleOption;index:number;source:GazetteParseResult}){
 return <div className="schedule-suggestions__table-shell"><p className="schedule-suggestions__term">{source.termLabel}</p><p className="schedule-suggestions__scroll-hint">مرّر الجدول أفقيًا لعرض جميع الأعمدة <span aria-hidden="true">←</span></p><div className="schedule-suggestions__timetable" role="region" tabIndex={0} aria-label={`جدول الجامعة للخيار ${index+1}؛ يمكن تمريره أفقيًا`}>
  <table><caption>جدول الجامعة للخيار {index+1} · {source.termLabel}</caption><colgroup><col className="schedule-col-code"/><col className="schedule-col-name"/><col className="schedule-col-section"/><col className="schedule-col-credits"/><col className="schedule-col-time"/><col className="schedule-col-time"/><col className="schedule-col-days"/><col className="schedule-col-instructor"/></colgroup><thead><tr>{['رقم المادة','اسم المادة','الشعبة','س.م','من الساعة','إلى الساعة','الأيام','المدرس'].map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>
   {option.choices.map(choice=>{
    const groups=new Map<string,{start:number;end:number;days:Day[];instructor:string}>();
    for(const slot of choice.slots){const key=[slot.start,slot.end,slot.instructor].join('|');const group=groups.get(key);if(group)group.days.push(slot.day);else groups.set(key,{start:slot.start,end:slot.end,days:[slot.day],instructor:slot.instructor})}
    const meetings=[...groups.values()].sort((a,b)=>a.start-b.start||a.days[0]-b.days[0]);
    return meetings.map((meeting,meetingIndex)=><tr key={`${choice.courseCode}:${choice.sectionNumber}:${meetingIndex}`}>
     {meetingIndex===0&&<><th scope="row" rowSpan={meetings.length} dir="ltr">{choice.courseCode}</th><td rowSpan={meetings.length} className="schedule-suggestions__course-name">{choice.courseName}</td><td rowSpan={meetings.length} dir="ltr">{choice.sectionNumber}</td><td rowSpan={meetings.length} dir="ltr">{choice.credits}</td></>}
     <td dir="ltr">{timeLabel(meeting.start)}</td><td dir="ltr">{timeLabel(meeting.end)}</td><td>{meeting.days.sort((a,b)=>a-b).map(day=>dayLabels[day]).join('، ')}</td><td>{meeting.instructor||'—'}</td>
    </tr>);
   })}
  </tbody></table>
 </div></div>;
}
const reasonLabels:Record<string,string>={mixed_language_tracks:'يوجد تعارض بين مساري اللغة. راجع اختيار المسار وتقدمك في الخطة.',conflicting_student_status:'المساق نفسه محدد مكتملًا وقيد الدراسة؛ راجع تقدمك.',unknown_student_course:'يتضمن التقدم مساقًا غير معروف في الخطة.',selected_courses_unavailable:'مساق محدد غير موجود ضمن الشعب المتاحة في البيانات المحفوظة أو لا يستوفي متطلباته المعروفة.',no_offered_eligible_courses:'لا توجد في بيانات الطرح الحالية مساقات تستوفي المتطلبات المعروفة.',no_nonconflicting_schedule_within_credit_limits:'لا يوجد جدول يحقق المتطلبات وحد الساعات دون تعارض في المحاضرات.',desired_credits_out_of_range:'العبء المختار خارج الحد المسموح للفصل.',invalid_time_preferences:'أحد تفضيلات الوقت غير صالح.',semester_type_mismatch:'الفصل المحدد لا يطابق الفصل المنشور.'};
export default function AcademicScheduleSuggestions({progress,track,syntheticPreview}:{progress:Record<string,AcademicProgress>;track:Track;syntheticPreview?:GazetteParseResult}){
 const officialSnapshot=syntheticPreview||(snapshot as GazetteParseResult);
 const [preferredCourses,setPreferredCourses]=useState<string[]>([]);
 const [courseChooserOpen,setCourseChooserOpen]=useState(false);
 const [result,setResult]=useState<SuggestionResult|null>(null);
 const [visibleCount,setVisibleCount]=useState(3);
 const [activeIndex,setActiveIndex]=useState(0);
 const semester=semesterOf(officialSnapshot.termLabel);
 const offeredCodes=new Set(officialSnapshot.courses.filter(course=>course.sections.some(section=>section.closure!=='closed')).map(course=>course.code));
 const availableCourses=courses.filter(course=>offeredCodes.has(course.code)&&!progress[course.code]);
 const absentCourses=courses.filter(course=>!offeredCodes.has(course.code));
 const statusFor=(course:AcademicCourse)=>{
  if(course.code==='5001128'||course.category==='remedial_outside_plan')return 'متطلب خاص؛ لا يُتوقع طرحه كشعبة محاضرة عادية.';
  const offering=officialSnapshot.courses.find(item=>item.code===course.code);
  return offering?'لا توجد شعب متاحة لهذا المساق في البيانات المعروضة.':syntheticPreview?'المساق غير موجود في بيانات المعاينة الاصطناعية.':'المساق غير موجود في النسخة المحفوظة؛ تحقّق من الجامعة بشأن طرحه.';
 };
 useEffect(()=>{setResult(null);setActiveIndex(0);setVisibleCount(3)},[officialSnapshot]);
 useEffect(()=>{setResult(null);setActiveIndex(0);setVisibleCount(3)},[progress,track]);
 function generate(event:FormEvent){event.preventDefault();if(!semester)return;
  const preferences:SchedulePreferences={completed:Object.entries(progress).filter(([,status])=>status==='completed').map(([code])=>code),current:Object.entries(progress).filter(([,status])=>status==='current').map(([code])=>code),track,termLabel:officialSnapshot.termLabel,semester,desiredCredits:semester==='summer'?7:15,requiredCourses:preferredCourses.filter(code=>!progress[code]),reduceGaps:true,balanceWorkload:true};
  setVisibleCount(3);setActiveIndex(0);setResult(suggestSchedules(courses,officialSnapshot,preferences));
 }
 const active=result?.options[activeIndex];
 return <section id="schedule-suggestions" className="schedule-suggestions" aria-labelledby="schedule-heading" dir="rtl" data-synthetic-preview={syntheticPreview?'true':undefined}>
  {syntheticPreview&&<div className="schedule-suggestions__synthetic" role="note"><strong>معاينة تطويرية ببيانات اصطناعية</strong><span>الأوقات والشعب أدناه أمثلة للاختبار فقط؛ ليست طرحًا جامعيًا ولا تصلح للتسجيل.</span></div>}
  <header className="schedule-suggestions__header"><span className="schedule-suggestions__eyebrow">{syntheticPreview?'معاينة محلية · بيانات اصطناعية':'CBC · المخطط الأكاديمي'}</span><h2 id="schedule-heading">اقتراح الجدول الدراسي</h2><p>اختر المساقات التي ترغب بدراستها، وسنقترح لك جداول مناسبة دون تعارض.</p></header>
  {syntheticPreview?<p className="schedule-suggestions__source">مصدر هذه المعاينة: بيانات اختبار محلية اصطناعية. لا تمثل جدول الجامعة.</p>:<p className="schedule-suggestions__source">نسخة محفوظة من <a href="https://web2.aabu.edu.jo/nara/reg/MatProgram/mat_program_main.jsp" target="_blank" rel="noopener noreferrer">جدول الجامعة العام</a>: {officialSnapshot.termLabel} · تاريخ الحفظ <time dir="ltr" dateTime={officialSnapshot.retrievedAt}>{officialSnapshot.retrievedAt.slice(0,10)}</time>. راجع الجامعة للتأكد من أي تغيير لاحق.</p>}
  {!syntheticPreview&&officialSnapshot.coverage==='verified_curriculum_subset'&&<p className="schedule-suggestions__warning">هذه شعب متحقق منها لمساقات الخطة ضمن نسخة جزئية من جدول الجامعة؛ لا تضمن شمول كل الطرح. بقيت {officialSnapshot.sourceAudit?.unresolvedRows||0} صفوف من الجدول العام دون حسم، وقد تغيب مساقات أخرى. راجع الجامعة قبل التسجيل.</p>}
  <form onSubmit={generate} className="schedule-suggestions__form">
   <details className="schedule-suggestions__course-selection" onToggle={event=>setCourseChooserOpen(event.currentTarget.open)}><summary>المساقات المطلوبة <span>اختياري</span></summary>{courseChooserOpen&&<><p>كل مساق تحدده سيظهر في جميع الجداول المقترحة. قد نضيف مساقات أخرى لإكمال حد الساعات.</p><div className="schedule-suggestions__course-prefs">{availableCourses.map(course=><label key={course.code}><input type="checkbox" checked={preferredCourses.includes(course.code)} onChange={()=>{setPreferredCourses(old=>old.includes(course.code)?old.filter(code=>code!==course.code):[...old,course.code]);setResult(null)}}/>{course.name_ar} <bdi dir="ltr">({course.code})</bdi></label>)}</div>{!availableCourses.length&&<p>لا توجد مساقات متبقية في بيانات الطرح الحالية.</p>}</>}</details>
   {!semester&&<p className="schedule-suggestions__warning" id="schedule-semester-error">تعذّر تحديد نوع الفصل من بيانات الطرح؛ لا يمكن حساب حدود الساعات.</p>}
   <details className="schedule-suggestions__status"><summary>حالة المساقات غير الموجودة أو المغلقة في البيانات المعروضة ({absentCourses.length})</summary><ul>{absentCourses.map(course=><li key={course.code}><bdi dir="ltr">{course.code}</bdi> · {course.name_ar}: {statusFor(course)}</li>)}</ul></details>
   <button type="submit" disabled={!semester} aria-describedby={!semester?'schedule-semester-error':undefined}>اقتراح جدول مناسب <span aria-hidden="true">←</span></button>
  </form>
  {result&&<div className="schedule-suggestions__results" id="schedule-results"><p className="schedule-suggestions__result-status" role="status" aria-live="polite">{result.options.length?`عُثر على ${result.options.length} جدولًا صالحًا وفق البيانات المتاحة.`:result.status==='source_unusable'?'لا يمكن استخدام بيانات الطرح الحالية.':'لم يُعثر على جدول صالح ضمن البيانات الحالية.'}</p>
   {result.reasons.filter(reason=>reasonLabels[reason]).map(reason=><p key={reason}>{reasonLabels[reason]}</p>)}
   {result.status==='source_unusable'&&<p className="schedule-suggestions__warning">بيانات الطرح غير صالحة أو تجاوز عمرها سبعة أيام. يلزم توفير بيانات رسمية حديثة قبل إنشاء الاقتراحات.</p>}
   {result.status==='no_verified_schedule_found'&&<p className="schedule-suggestions__warning">توقف البحث قبل فحص جميع التركيبات؛ لم يُعثر على جدول في الجزء المفحوص.</p>}
   {result.status==='no_valid_schedule'&&<p className="schedule-suggestions__warning">تحقق من تقدمك وحد الساعات ونطاق بيانات الطرح. لن نضيف شعبًا غير منشورة لإكمال الجدول.</p>}
   {result.truncated&&<p className="schedule-suggestions__warning">البحث غير شامل. الجداول المعروضة فقط هي التي اجتازت الفحص.</p>}
   {active&&<><div className="schedule-suggestions__result-head"><div><span className="schedule-suggestions__eyebrow">{syntheticPreview?'جدول اصطناعي للمعاينة':'الجدول المقترح'}</span><h3>الخيار {activeIndex+1} من {Math.min(visibleCount,result.options.length)}</h3></div><span className="schedule-suggestions__valid">دون تعارض</span></div>
    <div className="schedule-suggestions__option-nav" role="group" aria-label="خيارات الجدول">{result.options.slice(0,visibleCount).map((_,index)=><button key={index} type="button" aria-pressed={activeIndex===index} onClick={()=>setActiveIndex(index)}>الخيار {index+1}</button>)}{result.options.length>visibleCount&&<button type="button" className="schedule-suggestions__more" onClick={()=>setVisibleCount(count=>Math.min(count+3,result.options.length))}>عرض المزيد</button>}</div>
    <article className="schedule-suggestions__option" aria-label={`الخيار ${activeIndex+1}`}><div className="schedule-suggestions__metrics"><span><strong>{active.credits}</strong> ساعة معتمدة</span><span><strong>{active.locationListedDays.length}</strong> أيام حضور محددة</span><span>دون تعارض</span></div><UniversitySchedule option={active} index={activeIndex} source={officialSnapshot}/><details className="schedule-suggestions__details"><summary>المساقات والشعب <span>({active.choices.length})</span></summary><ul>{active.choices.map(choice=><li key={choice.courseCode}><strong>{choice.courseName}</strong><span><bdi dir="ltr">{choice.courseCode}</bdi> · شعبة <bdi dir="ltr">{choice.sectionNumber}</bdi> · {choice.credits} ساعات</span></li>)}</ul></details><p className="schedule-suggestions__caution">{syntheticPreview?'هذه الشعب والأوقات افتراضية للمعاينة فقط ولا تمثل بيانات الجامعة.':'تحتاج المقاعد ومواقع التدريب وإمكان الانتقال بين القاعات إلى تأكيد من الجامعة.'}</p></article>
   </>}
  </div>}
 </section>;
}

