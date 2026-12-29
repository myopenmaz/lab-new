export type CurriculumCourse={id:string;code:string;name:string;credits:number;category:string;requirement_text:string|null;rules_verified:boolean;cbc_course_id:string|null};
export type CourseRelation={course_id:string;required_course_id:string;relation:string;requirement_group:string;allow_concurrent:boolean};
export type StudyStatus='completed'|'current'|'planned';
export type EligibilityStatus=StudyStatus|'academically_eligible'|'eligible_with_review'|'needs_prerequisite'|'needs_review';

const CREDIT_CAPS:Record<string,number>={
 university_required:18,
 university_other:9,
 college_required:19,
 department_required:83,
 department_elective:3
};

export function creditedCompletedHours(courses:CurriculumCourse[],state:Map<string,StudyStatus>){
 const totals=new Map<string,number>();
 for(const course of courses){
  if(state.get(course.id)!=='completed'||course.category==='university_remedial')continue;
  totals.set(course.category,(totals.get(course.category)||0)+Number(course.credits||0));
 }
 let total=0;
 for(const [category,hours] of totals)total+=Math.min(hours,CREDIT_CAPS[category]??hours);
 return total;
}

export function eligibility(course:CurriculumCourse,relations:CourseRelation[],state:Map<string,StudyStatus>):EligibilityStatus{
 const own=state.get(course.id);if(own)return own;
 const prerequisites=relations.filter(r=>r.course_id===course.id&&r.relation==='prerequisite');
 const groups=new Map<string,CourseRelation[]>();
 for(const r of prerequisites){const group=groups.get(r.requirement_group)||[];group.push(r);groups.set(r.requirement_group,group)}
 for(const options of groups.values()){
  const met=options.some(r=>state.get(r.required_course_id)==='completed'||(r.allow_concurrent&&state.get(r.required_course_id)==='current'));
  if(!met)return 'needs_prerequisite';
 }
 // Some plan rows contain compound "or concurrent"/graduation wording that we intentionally
 // keep as review-required. Known prerequisite relationships can still unlock a cautious
 // recommendation instead of leaving the course permanently blocked.
 if(!course.rules_verified)return prerequisites.length?'eligible_with_review':'needs_review';
 // Corequisites may be taken alongside this course; actual semester availability remains a college decision.
 return 'academically_eligible';
}
