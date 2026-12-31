'use client';
import {useMemo,useRef,useState} from 'react';
import reference from '../data/aabu_nursing_curriculum_rules_2024_2025.json';
import {completedCredits,courseTrack,evaluateCourse,possibleBundle,requirementCourses,trackConflict,type AcademicCourse,type Rule,type Track} from '../lib/academic-planner';
import AcademicScheduleSuggestions from './AcademicScheduleSuggestions';
import FocusedDependencyDiagram from './FocusedDependencyDiagram';
import type {TimetableStatusResponse} from '../lib/timetable-store';
import './academic-curriculum-map.css';

const courses=reference.courses as AcademicCourse[];
const byCode=new Map(courses.map(course=>[course.code,course]));
const categories=reference.categories as Record<string,{name_ar:string;required_credits:number;requires_confirmation?:boolean}>;
const categoryOrder=['university_required','university_elective_inferred','college_required','department_required','department_elective','remedial_outside_plan'];
function label(code:string){const c=byCode.get(code);return c?`${c.name_ar} (${code})`:code}
function ruleText(rule:Rule):string{
 switch(rule.type){
  case 'passed':return `النجاح مسبقًا في ${label(rule.course)}`;
  case 'passed_or_concurrent':return `النجاح مسبقًا أو دراسة ${label(rule.course)} في الفصل نفسه`;
  case 'concurrent':return `دراسة ${label(rule.course)} في الفصل نفسه`;
  case 'any_of':return `يكفي أحد البدائل: ${rule.options.map(ruleText).join('؛ أو ')}`;
  case 'special_status':return 'استثناء خاص يتطلب تأكيد دائرة التسجيل؛ لا يُحتسب تلقائيًا';
 }
}
function requirementCount(count:number){return count===1?'متطلب واحد':count===2?'متطلبان':`${count} متطلبات`}
function deliveryLabel(value:string){return ({clinical:'سريري',lab:'عملي',fieldwork:'تدريب ميداني',unspecified:'نوع التدريس غير محدد في المرجع'} as Record<string,string>)[value]||value}
function stateLabel(state:string){return ({completed:'مكتمل',current:'قيد الدراسة',ready:'متاح',paired:'يحتاج مساقًا مرافقًا',blocked:'بانتظار المتطلبات',review:'يحتاج مراجعة'} as Record<string,string>)[state]||state}
type Progress='completed'|'current';
type Props={versionId:string;courseIds:Record<string,string>;initialProgress:Record<string,Progress>;initialTrack:Track;initialRevision:number;initialTimetable?:TimetableStatusResponse|null};
export default function AcademicCurriculumMap({versionId,courseIds,initialProgress,initialTrack,initialRevision,initialTimetable=null}:Props){
 const [progress,setProgress]=useState(initialProgress);
 const [track,setTrack]=useState<Track>(initialTrack);
 const [revision,setRevision]=useState(initialRevision);
 const [saveState,setSaveState]=useState<'saved'|'saving'|'error'|'conflict'>('saved');
 const [saveError,setSaveError]=useState('');
 const [selected,setSelected]=useState('1001110');
 const [categoryFilter,setCategoryFilter]=useState('all');
 const [statusFilter,setStatusFilter]=useState('all');
 const [query,setQuery]=useState('');
 const detailRef=useRef<HTMLElement>(null);
 function choose(code:string){if(!filtered.some(course=>course.code===code)){setCategoryFilter('all');setStatusFilter('all');setQuery('')}setSelected(code);requestAnimationFrame(()=>{detailRef.current?.scrollIntoView({block:'start'});detailRef.current?.focus({preventScroll:true})})}
 const completed=useMemo(()=>new Set(Object.entries(progress).filter(([,status])=>status==='completed').map(([code])=>code)),[progress]);
 const current=useMemo(()=>new Set(Object.entries(progress).filter(([,status])=>status==='current').map(([code])=>code)),[progress]);
 const mixed=trackConflict(completed,new Set(current),track);
 function status(course:AcademicCourse){
  if(progress[course.code]==='completed')return 'completed';
  if(progress[course.code]==='current')return 'current';
  if(mixed||trackConflict(new Set([...completed,...current]),new Set([course.code]),track))return 'review';
  if(course.category==='remedial_outside_plan')return 'review';
  const direct=evaluateCourse(course,completed,new Set([course.code]),track);
  if(direct.eligible)return 'ready';
  if(direct.review)return 'review';
  if(possibleBundle(course,courses,completed,track).possible)return 'paired';
  return 'blocked';
 }
 const filtered=courses.filter(course=>(categoryFilter==='all'||categoryFilter===course.category)
  &&(statusFilter==='all'||statusFilter===status(course))
  &&(!query||`${course.code} ${course.name_ar}`.toLocaleLowerCase().includes(query.toLocaleLowerCase().trim())));
 const visibleCode=filtered.some(course=>course.code===selected)?selected:filtered[0]?.code;
 const selectedCourse=byCode.get(visibleCode||selected)||courses[0];
 const chosenStatus=status(selectedCourse);
 const bundle=possibleBundle(selectedCourse,courses,completed,track);
 const unlocks=courses.filter(course=>course.code!==selectedCourse.code&&course.requirements.some(rule=>requirementCourses(rule).includes(selectedCourse.code)));
 const completedHours=mixed?null:completedCredits(courses,completed);
 async function save(payload:{courseId:string|null;status:Progress|null;languageTrack:Track;updateTrack:boolean}){
  if(saveState==='saving')return;
  setSaveState('saving');setSaveError('');
  try{
   const response=await fetch('/api/student/course-state',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,versionId,expectedRevision:revision})});
   const body=await response.json().catch(()=>({}));
   if(response.status===409){
    const current=body.current;
    if(current){setProgress(current.progress||{});setTrack(current.track||null);setRevision(Number(current.revision)||0)}
    setSaveState('conflict');return;
   }
   if(!response.ok)throw new Error(body.error||'save_failed');
   if(payload.courseId){setProgress(old=>{const next={...old};const code=Object.keys(courseIds).find(key=>courseIds[key]===payload.courseId);if(code){if(payload.status)next[code]=payload.status;else delete next[code]}return next})}
   if(payload.updateTrack)setTrack(payload.languageTrack);
   setRevision(Number(body.revision));setSaveState('saved');
  }catch(error){setSaveError(error instanceof Error?error.message:'save_failed');setSaveState('error')}
 }
 function changeProgress(code:string,value:Progress|null){void save({courseId:courseIds[code],status:value,languageTrack:track,updateTrack:false})}
 function changeTrack(value:Track){void save({courseId:null,status:null,languageTrack:value,updateTrack:true})}
 return <section className="academic-map" dir="rtl" aria-labelledby="academic-map-heading">
  <header className="academic-map__header"><div><span className="student-eyebrow">خطة التمريض 2024/2025</span><h2 id="academic-map-heading">خارطة الخطة الدراسية</h2><p>استكشف المساقات ومتطلباتها. الأهلية هنا أكاديمية مبدئية، وليست تأكيدًا لطرح الشعبة أو التسجيل.</p><a className="academic-map__schedule-link" href="#schedule-suggestions">انتقل إلى اقتراح الجدول</a></div><div className="academic-map__counter"><strong dir="ltr">{completedHours===null?'تحتاج مراجعة':`${completedHours} / 132`}</strong><span>ساعة معتمدة مكتملة من أصل 132</span><progress max={132} value={completedHours===null?0:completedHours} aria-label="التقدم في الساعات المعتمدة"/></div></header>
  <p className="academic-map__notice">حالتك هنا من إدخالك، وليست سجلًا جامعيًا رسميًا. تُحفظ بأمان في حسابك داخل CBC LAB وتُستخدم لحساب أهلية المساقات والجدول المقترح. لا تُحتسب المساقات قيد الدراسة ضمن الساعات المكتملة.</p>
  <div className={`academic-map__save-state academic-map__save-state--${saveState}`} role={saveState==='error'?'alert':'status'} aria-live="polite">
   {saveState==='saved'?(revision>0?'تم حفظ تقدمك في حساب LAB.':'لم تُدخل تقدمًا بعد؛ سيُحفظ عند التعديل.'):saveState==='saving'?'جار حفظ تقدمك في حساب LAB…':saveState==='error'?<>تعذّر حفظ التعديل. لم تتغير الحالة المعروضة. <button type="button" onClick={()=>window.location.reload()}>إعادة تحميل الحالة المحفوظة</button><span className="sr-only"> {saveError}</span></>:'تغير تقدمك في جلسة أخرى؛ عُرضت النسخة الأحدث. أعد اختيار التعديل إذا أردت تطبيقه.'}
  </div>
  <fieldset className="academic-map__tracks"><legend>مسار اللغة الاختياري</legend><label><input type="radio" name="language-track" checked={track===null} disabled={saveState==='saving'} onChange={()=>changeTrack(null)}/> لم أحدد بعد</label><label><input type="radio" name="language-track" checked={track==='german'} disabled={saveState==='saving'} onChange={()=>changeTrack('german')}/> الألمانية</label><label><input type="radio" name="language-track" checked={track==='english'} disabled={saveState==='saving'} onChange={()=>changeTrack('english')}/> الإنجليزية</label><small>اختر الألمانية أو الإنجليزية دون خلط. الإنجليزية (1) الإلزامية 5001121 لا تُعد خلطًا.</small></fieldset>
  {mixed&&<p className="academic-map__alert" role="alert">يوجد تعارض بين مسارك المختار والمواد المدخلة أو بين مساري اللغة في تقدمك. راجع سجلك واختيار المسار؛ لن تُعرض أهلية تلقائية حتى يُحل التعارض.</p>}
  <div className="academic-map__filters"><label>ابحث بالاسم أو الرقم<input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="مثال: أساسيات التمريض أو 1001110"/></label><label>المجموعة<select value={categoryFilter} onChange={event=>setCategoryFilter(event.target.value)}><option value="all">جميع المجموعات</option>{categoryOrder.map(key=><option key={key} value={key}>{categories[key].name_ar}</option>)}</select></label></div>
  <div className="academic-map__status-filters" role="group" aria-label="تصفية المساقات حسب الحالة">{([['all','الكل'],['ready','متاح'],['paired','يحتاج موادًا مرافقة'],['blocked','غير متاح'],['current','قيد الدراسة'],['completed','مكتمل'],['review','يحتاج مراجعة']] as const).map(([value,text])=><button key={value} type="button" aria-pressed={statusFilter===value} onClick={()=>setStatusFilter(value)}>{text}</button>)}</div>
  <p className="academic-map__count" role="status">{filtered.length} مساقًا في المسار · اختر مساقًا لعرض متطلباته وتحديث حالتك</p>
  <div className="academic-map__layout"><div className="academic-map__list" role="region" aria-label="قائمة مساقات الخطة">
   {categoryOrder.map(category=>{const group=filtered.filter(course=>course.category===category);if(!group.length)return null;return <section key={category} className="academic-map__group" aria-labelledby={`academic-group-${category}`}><h3 id={`academic-group-${category}`}>{categories[category].name_ar}<small>المكتمل: {group.filter(course=>status(course)==='completed').length} من {group.length} · {categories[category].required_credits} ساعة مطلوبة{category==='university_elective_inferred'?' · الحصة تحتاج تأكيدًا':''}</small></h3><ul>{group.map(course=>{const s=status(course);return <li key={course.code} className={`academic-map__roadmap-item academic-map__roadmap-item--${s}`}><button id={`academic-course-${course.code}`} type="button" className={`academic-map__course ${selectedCourse.code===course.code?'academic-map__course--selected':''}`} onClick={()=>choose(course.code)} aria-pressed={selectedCourse.code===course.code}><span className="academic-map__course-main"><b>{course.name_ar}</b><span><bdi dir="ltr">{course.code}</bdi> · الساعات: {course.credits}{course.requirements.length?` · ${requirementCount(course.requirements.length)}`:''}</span></span><span className={`academic-map__badge academic-map__badge--${s}`}>{stateLabel(s)}</span></button></li>})}</ul></section>})}
   {!filtered.length&&<p>لا توجد مساقات تطابق البحث.</p>}
  </div>{filtered.length>0&&<article ref={detailRef} tabIndex={-1} className="academic-map__detail" aria-labelledby="academic-course-heading" key={selectedCourse.code}>
   <button type="button" className="academic-map__back" onClick={()=>{const target=document.getElementById(`academic-course-${selectedCourse.code}`);target?.scrollIntoView({block:'center'});target?.focus({preventScroll:true})}}>العودة إلى قائمة المساقات</button>
   <div className="academic-map__detail-heading"><div><span className="student-eyebrow">تفاصيل المساق</span><h3 id="academic-course-heading">{selectedCourse.name_ar}</h3><p><bdi dir="ltr">{selectedCourse.code}</bdi> · الساعات المعتمدة: {selectedCourse.credits} · {deliveryLabel(selectedCourse.delivery)}</p></div><span className={`academic-map__badge academic-map__badge--${chosenStatus}`}>{stateLabel(chosenStatus)}</span></div>
   <FocusedDependencyDiagram course={selectedCourse} courses={courses} status={status} statusLabel={stateLabel}/>
   <fieldset className="academic-map__progress"><legend>حالتي في هذا المساق</legend><button type="button" disabled={saveState==='saving'} aria-pressed={!progress[selectedCourse.code]} onClick={()=>changeProgress(selectedCourse.code,null)}>لم أدرسه</button><button type="button" disabled={saveState==='saving'} aria-pressed={progress[selectedCourse.code]==='current'} onClick={()=>changeProgress(selectedCourse.code,'current')}>قيد الدراسة</button><button type="button" disabled={saveState==='saving'} aria-pressed={progress[selectedCourse.code]==='completed'} onClick={()=>changeProgress(selectedCourse.code,'completed')}>مكتمل بنجاح</button></fieldset>
   <div className="academic-map__flow"><div><h4>متطلبات المساق</h4>{selectedCourse.requirements.length?<ul>{selectedCourse.requirements.map((rule,index)=><li key={index}>{ruleText(rule)}</li>)}</ul>:<p>لا يذكر المرجع متطلبات سابقة لهذا المساق.</p>}</div><div className="academic-map__flow-center" aria-hidden="true">المساق المحدد</div><div><h4>مساقات ترتبط بمتطلباته</h4>{unlocks.length?<ul>{unlocks.map(course=><li key={course.code}><button type="button" onClick={()=>choose(course.code)}>{course.name_ar} <bdi dir="ltr">({course.code})</bdi><small>{stateLabel(status(course))}</small></button></li>)}</ul>:<p>لا توجد علاقات أخرى موثقة في المرجع.</p>}</div></div>
   {chosenStatus==='paired'&&<p className="academic-map__hint">يمكن استيفاء الشروط المعروفة بتسجيل هذه المواد في الفصل نفسه: {bundle.courses.filter(code=>code!==selectedCourse.code).map(label).join('، ')}. تحقق من طرحها وتعارض أوقاتها قبل اختيارها.</p>}
   {chosenStatus==='blocked'&&<p className="academic-map__hint">هذا المساق غير متاح بعد وفق التقدم المدخل. اقرأ الشروط أعلاه، وتأكد من نجاح المتطلبات السابقة ومن تسجيل المواد المتزامنة معًا.</p>}
   {selectedCourse.review_flags.length>0&&<p className="academic-map__review">تنبيه مصدر: لهذا المساق شرط أو استثناء يحتاج مراجعة رسمية. لا يُفعّل الاستثناء تلقائيًا.</p>}
   {selectedCourse.category==='remedial_outside_plan'&&<p className="academic-map__review">المساق الاستدراكي مشروط بنتيجة امتحان المستوى، وخارج 132 ساعة. أثره على الحد الفصلي غير مؤكد.</p>}
   {courseTrack(selectedCourse.code)&&<p className="academic-map__hint">هذا المساق من مسار {courseTrack(selectedCourse.code)==='german'?'الألمانية':'الإنجليزية'} الاختياري. لا يجوز جمعه مع المسار الآخر.</p>}
  </article>}</div>
  <AcademicScheduleSuggestions progress={progress} track={track} initialTimetable={initialTimetable}/>
  <p className="academic-map__footer">المصدر: حزمة قواعد خطة التمريض 2024/2025. مجموع 132 ساعة معروف، لكنه لا يثبت استيفاء جميع المتطلبات؛ خدمة المجتمع إلزامية وصفر ساعات. تصنيف وحصة مجموعة اللغات 9 ساعات مستنتجان ويحتاجان تأكيدًا من الجامعة. تذكر الحزمة أن مصدرها PDF رفعه المستخدم، لكن النسخة الأصلية غير متاحة هنا للتحقق المستقل من النقل.</p>
 </section>;
}

