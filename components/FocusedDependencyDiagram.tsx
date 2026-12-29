import {requirementCourses,type AcademicCourse,type Rule} from '../lib/academic-planner';
import './focused-dependency-diagram.css';

type Props={course:AcademicCourse;courses:AcademicCourse[];status:(course:AcademicCourse)=>string;statusLabel:(status:string)=>string};
function relationLabel(rule:Rule):string{
 switch(rule.type){
  case 'passed':return 'نجاح سابق';
  case 'concurrent':return 'في الفصل نفسه';
  case 'passed_or_concurrent':return 'سابق أو في الفصل نفسه';
  case 'any_of':return 'أحد البدائل';
  case 'special_status':return 'استثناء يحتاج مراجعة';
 }
}
function matchingRules(rule:Rule,code:string,alternative=false):{type:string;label:string}[]{
 if(rule.type==='any_of')return rule.options.flatMap(option=>matchingRules(option,code,true));
 if(rule.type==='special_status'||rule.course!==code)return [];
 return [{type:alternative?'any_of':rule.type,label:`${alternative?'أحد بدائل الشرط — ':''}${relationLabel(rule)}`}];
}
function progressText(state:string):string{
 if(state==='completed')return 'مكتمل بنجاح';
 if(state==='current')return 'قيد الدراسة؛ ليس نجاحًا سابقًا';
 return 'غير مسجل مكتملًا';
}
function RuleNode({rule,byCode,status}:{rule:Rule;byCode:Map<string,AcademicCourse>;status:Props['status']}){
 if(rule.type==='any_of')return <div className="focused-dependency__or-group"><strong>يكفي أحد البدائل</strong><div className="focused-dependency__or-options">{rule.options.map((option,index)=><div key={index} className="focused-dependency__or-option">{index>0&&<span className="focused-dependency__or-word">أو</span>}<RuleNode rule={option} byCode={byCode} status={status}/></div>)}</div></div>;
 if(rule.type==='special_status')return <div className="focused-dependency__node focused-dependency__node--special_status"><span className="focused-dependency__relation">{relationLabel(rule)}</span><strong>تحقق من دائرة التسجيل</strong></div>;
 const course=byCode.get(rule.course);
 return <div className={`focused-dependency__node focused-dependency__node--${rule.type}`}><span className="focused-dependency__relation">{relationLabel(rule)}</span><strong>{course?.name_ar||rule.course}</strong><bdi dir="ltr">{rule.course}</bdi>{course&&<small>تقدمك: {progressText(status(course))}</small>}</div>;
}
export default function FocusedDependencyDiagram({course,courses,status,statusLabel}:Props){
 const byCode=new Map(courses.map(item=>[item.code,item]));
 const downstream=courses.filter(item=>item.code!==course.code&&item.requirements.some(rule=>requirementCourses(rule).includes(course.code)));
 return <details className="focused-dependency" key={course.code}>
  <summary><span className="focused-dependency__disclosure" aria-hidden="true">⌄</span>اعرض خريطة العلاقات للمساق المحدد</summary>
  <div className="focused-dependency__legend" aria-label="مفتاح العلاقات"><span className="focused-dependency__legend-passed">نجاح سابق</span><span className="focused-dependency__legend-concurrent">في الفصل نفسه</span><span className="focused-dependency__legend-flex">سابق أو في الفصل نفسه</span><span className="focused-dependency__legend-or">أحد البدائل</span></div>
  <div className="focused-dependency__map" aria-label={`خريطة علاقات ${course.name_ar}`}>
   {course.requirements.length>0?<><h4>متطلبات المساق</h4><div className="focused-dependency__branches focused-dependency__branches--parents">{course.requirements.map((rule,index)=><div className="focused-dependency__branch" key={index}><span className="focused-dependency__and">{index>0?'و — شرط آخر':'شرط مطلوب'}</span><RuleNode rule={rule} byCode={byCode} status={status}/></div>)}</div><div className="focused-dependency__connector" aria-hidden="true"/></>:<p className="focused-dependency__empty">لا تذكر الخطة متطلبات لهذا المساق.</p>}
   <div className="focused-dependency__selected"><span>المساق المحدد</span><strong>{course.name_ar}</strong><bdi dir="ltr">{course.code}</bdi><small>{statusLabel(status(course))}</small></div>
   {downstream.length>0?<><div className="focused-dependency__connector" aria-hidden="true"/><h4>مساقات تشير إليه في شروطها</h4><p className="focused-dependency__caution">قد يكون الارتباط شرط نجاح سابق أو دراسة متزامنة أو بديلًا. لا يعني موقع البطاقة أن المساق يُدرس في فصل لاحق، ولا يعني أنه متاح الآن.</p><div className="focused-dependency__branches focused-dependency__branches--children">{downstream.map(item=>{const relations=item.requirements.flatMap(rule=>matchingRules(rule,course.code));return <div className="focused-dependency__branch" key={item.code}><div className={`focused-dependency__node focused-dependency__node--${relations[0]?.type||'downstream'}`}><span className="focused-dependency__relation">{relations.map(relation=>relation.label).join('؛ ')}</span><strong>{item.name_ar}</strong><bdi dir="ltr">{item.code}</bdi><small>{statusLabel(status(item))}</small></div></div>})}</div></>:<p className="focused-dependency__empty">لا توجد مساقات أخرى ترتبط به في الخطة.</p>}
  </div>
 </details>;
}

