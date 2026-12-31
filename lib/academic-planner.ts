/** Rules transcribed in the supplied AABU 2024/2025 reference package. No network or AI decisions. */
export type Rule={type:'passed'|'passed_or_concurrent'|'concurrent';course:string}|{type:'any_of';options:Rule[]}|{type:'special_status';value:string};
export type AcademicCourse={code:string;name_ar:string;credits:number;category:string;delivery:string;requirements:Rule[];review_flags:string[];source_page:number};
export type Track='german'|'english'|null;
export type RuleResult={eligible:boolean;unmet:Rule[];review:boolean;trackConflict:boolean};
export const GERMAN=['5001190','5001191','5001192'];
export const ENGLISH=['5001193','5001194','5001195'];
const german=new Set(GERMAN),english=new Set(ENGLISH);
export function courseTrack(code:string):Track{return german.has(code)?'german':english.has(code)?'english':null}
export function trackConflict(completed:ReadonlySet<string>,proposed:ReadonlySet<string>,selected:Track=null):boolean{
 const all=[...completed,...proposed];
 const hasGerman=all.some(code=>german.has(code));
 const hasEnglish=all.some(code=>english.has(code));
 return hasGerman&&hasEnglish || selected==='german'&&hasEnglish || selected==='english'&&hasGerman;
}
export function ruleMet(rule:Rule,completed:ReadonlySet<string>,proposed:ReadonlySet<string>):boolean{
 switch(rule.type){
  case 'passed': return completed.has(rule.course);
  case 'passed_or_concurrent':return completed.has(rule.course)||proposed.has(rule.course);
  case 'concurrent':return proposed.has(rule.course);
  case 'any_of':return rule.options.some(option=>ruleMet(option,completed,proposed));
  case 'special_status':return false; // Registrar-only exception. Never infer it.
 }
}
export function evaluateCourse(course:AcademicCourse,completed:ReadonlySet<string>,proposed:ReadonlySet<string>,selected:Track=null):RuleResult{
 const conflict=trackConflict(completed,proposed,selected);
 const unmet=course.requirements.filter(rule=>!ruleMet(rule,completed,proposed));
 // The source is ambiguous about whether 1001453 permits same-term alternatives.
 // A prior pass is accepted; the disputed concurrent path requires review.
 const disputed=course.code==='1001453'&&!['1001331','1001335'].some(code=>completed.has(code));
 const remedial=course.category==='remedial_outside_plan';
 return {eligible:!completed.has(course.code)&&!conflict&&!unmet.length&&!disputed&&!remedial,
  unmet,review:disputed||remedial||course.review_flags.includes('clarify_graduate_exception'),trackConflict:conflict};
}
export function validateTerm(courses:AcademicCourse[],completed:ReadonlySet<string>,proposed:ReadonlySet<string>,selected:Track=null){
 const byCode=new Map(courses.map(course=>[course.code,course]));
 const errors:string[]=[];
 if(trackConflict(completed,proposed,selected))errors.push('mixed_language_tracks');
 for(const code of proposed){
  const course=byCode.get(code);
  if(!course){errors.push('unknown_course:'+code);continue}
  if(completed.has(code))errors.push('already_completed:'+code);
  if(!evaluateCourse(course,completed,proposed,selected).eligible)errors.push('unmet_requirements:'+code);
 }
 return {valid:errors.length===0,errors};
}
/**
 * Degree category credit ceilings from the verified 132-hour plan. This is the
 * single source of truth shared by the completed-credits summary and the
 * scheduler's category caps, so the two can no longer drift apart. These cap the
 * credits that count toward the degree per category; they are NOT the per-term
 * load limits (12-18 regular / 4-10 summer), which live with the scheduler.
 */
export const DEGREE_CATEGORY_CAPS:Record<string,number>={university_required:18,university_elective_inferred:9,college_required:19,department_required:83,department_elective:3};

/**
 * True only when a rule branch cannot be rescued in the same term because it
 * demands a strict prior pass that is missing. Concurrent /
 * passed-or-concurrent rules are same-term-rescuable and are not strict blocks.
 */
export function strictPassMissing(rule:Rule,completed:ReadonlySet<string>):boolean{
 switch(rule.type){
  case 'passed':return !completed.has(rule.course);
  case 'any_of':return rule.options.every(option=>strictPassMissing(option,completed));
  default:return false;
 }
}

/**
 * Same-term companion courses a rule forces once it is not already satisfied.
 * `any_of` alternatives are traversed: the first branch whose strict prior
 * passes are already met is chosen (deterministic, source order); if no branch
 * is strictly achievable the first branch is returned so validation reports the
 * honest failure instead of silently ignoring the group.
 */
export function forcedCompanionCourses(rule:Rule,completed:ReadonlySet<string>,proposed:ReadonlySet<string>):string[]{
 switch(rule.type){
  case 'concurrent':return proposed.has(rule.course)?[]:[rule.course];
  case 'passed_or_concurrent':return completed.has(rule.course)||proposed.has(rule.course)?[]:[rule.course];
  case 'any_of':{
   if(ruleMet(rule,completed,proposed))return [];
   const branch=rule.options.find(option=>!strictPassMissing(option,completed))??rule.options[0];
   return branch?forcedCompanionCourses(branch,completed,proposed):[];
  }
  default:return [];
 }
}

/** Find an academically valid companion bundle without overriding strict prior-pass rules. */
export function possibleBundle(course:AcademicCourse,courses:AcademicCourse[],completed:ReadonlySet<string>,selected:Track=null){
 const byCode=new Map(courses.map(row=>[row.code,row]));
 const proposed=new Set<string>([course.code]);
 for(let pass=0;pass<courses.length;pass++){
  let changed=false;
  for(const code of [...proposed]){
   const row=byCode.get(code);
   if(!row)continue;
   for(const rule of row.requirements){
    if(ruleMet(rule,completed,proposed))continue;
    for(const companion of forcedCompanionCourses(rule,completed,proposed)){
     if(!proposed.has(companion)){proposed.add(companion);changed=true;}
    }
   }
  }
  if(!changed)break;
 }
 const result=validateTerm(courses,completed,proposed,selected);
 return {possible:result.valid,courses:[...proposed],errors:result.errors};
}
export function requirementCourses(rule:Rule):string[]{return rule.type==='any_of'?rule.options.flatMap(requirementCourses):'course' in rule?[rule.course]:[]}
export function completedCredits(courses:AcademicCourse[],completed:ReadonlySet<string>):number{
 const caps=DEGREE_CATEGORY_CAPS;
 const sums:Record<string,number>={};
 for(const course of courses)if(completed.has(course.code)&&course.category in caps&&!(course.category==='university_elective_inferred'&&trackConflict(completed,new Set())))sums[course.category]=(sums[course.category]||0)+course.credits;
 return Object.entries(caps).reduce((total,[category,cap])=>total+Math.min(cap,sums[category]||0),0);
}

