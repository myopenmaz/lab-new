import type {AcademicCourse,Rule} from './academic-planner';

export type CatalogCourseRow={id:string;version_id:string;code:string;name:string;credits:number;category:string};
export type CatalogRelationshipRow={course_id:string;required_course_id:string;relation:string;allow_concurrent:boolean};

const categoryAliases:Record<string,string>={
  university_elective_inferred:'university_other',
  remedial_outside_plan:'university_remedial'
};

const documentedOmissions=new Set([
  '1001448|1001445|prerequisite|false',
  '1001453|1001331|prerequisite|true',
  '1001453|1001335|prerequisite|true'
]);
function ruleEdges(courseCode:string,rule:Rule):string[]{
  if(rule.type==='passed')return [`${courseCode}|${rule.course}|prerequisite|false`];
  if(rule.type==='passed_or_concurrent')return [`${courseCode}|${rule.course}|prerequisite|true`];
  if(rule.type==='concurrent')return [`${courseCode}|${rule.course}|corequisite|false`];
  if(rule.type==='any_of')return rule.options.flatMap(option=>ruleEdges(courseCode,option));
  return [];
}
export function expectedCatalogRelationshipKeys(approved:AcademicCourse[]){
  return new Set(approved.flatMap(course=>course.requirements.flatMap(rule=>ruleEdges(course.code,rule))).filter(key=>!documentedOmissions.has(key)));
}

export function validateAcademicCatalog(rows:CatalogCourseRow[],relationships:CatalogRelationshipRow[],versionId:string,approved:AcademicCourse[]){
  const issues:string[]=[];
  const byCode=new Map(rows.map(row=>[row.code,row]));
  const byId=new Map(rows.map(row=>[row.id,row]));
  const ids=new Set(rows.map(row=>row.id));
  if(rows.length!==approved.length||byCode.size!==approved.length)issues.push(`expected_61_unique_courses_found_${rows.length}_${byCode.size}`);
  for(const course of approved){
    const row=byCode.get(course.code);
    if(!row){issues.push(`missing_course_${course.code}`);continue}
    if(row.version_id!==versionId)issues.push(`wrong_version_${course.code}`);
    if(Number(row.credits)!==course.credits)issues.push(`credit_mismatch_${course.code}`);
    const expected=categoryAliases[course.category]||course.category;
    if(row.category!==expected)issues.push(`category_mismatch_${course.code}`);
  }
  if(relationships.length!==67)issues.push(`expected_67_relationships_found_${relationships.length}`);
  const actualEdges=new Set<string>();
  for(const edge of relationships){
    if(!ids.has(edge.course_id)||!ids.has(edge.required_course_id))issues.push('orphan_relationship');
    if(edge.course_id===edge.required_course_id)issues.push('self_relationship');
    if(!['prerequisite','corequisite','related_course'].includes(edge.relation))issues.push('invalid_relationship_type');
    const course=byId.get(edge.course_id),required=byId.get(edge.required_course_id);
    if(course&&required)actualEdges.add(`${course.code}|${required.code}|${edge.relation}|${Boolean(edge.allow_concurrent)}`);
  }
  if(actualEdges.size!==relationships.length)issues.push('duplicate_relationship_identity');
  const expectedEdges=expectedCatalogRelationshipKeys(approved);
  for(const key of expectedEdges)if(!actualEdges.has(key))issues.push(`missing_relationship_${key}`);
  for(const key of actualEdges)if(!expectedEdges.has(key))issues.push(`unexpected_relationship_${key}`);
  if(issues.length)throw new Error(`LAB curriculum catalog validation failed: ${issues.slice(0,12).join(',')}`);
  return Object.fromEntries(rows.map(row=>[row.code,row.id]));
}
