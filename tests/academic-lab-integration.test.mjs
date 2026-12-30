import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {expectedCatalogRelationshipKeys,validateAcademicCatalog} from '../lib/academic-catalog.ts';

const approved=JSON.parse(readFileSync(new URL('../data/aabu_nursing_curriculum_rules_2024_2025.json',import.meta.url),'utf8')).courses;
const versionId='00000000-0000-4000-8000-000000000001';
const categoryAliases={university_elective_inferred:'university_other',remedial_outside_plan:'university_remedial'};
const rows=approved.map((course,index)=>({id:`00000000-0000-4000-8000-${String(index+2).padStart(12,'0')}`,version_id:versionId,code:course.code,name:course.name_ar,credits:course.credits,category:categoryAliases[course.category]||course.category}));
const rowByCode=new Map(rows.map(row=>[row.code,row]));
const relationships=[...expectedCatalogRelationshipKeys(approved)].map(key=>{
  const [course,required,relation,allowConcurrent]=key.split('|');
  return {course_id:rowByCode.get(course).id,required_course_id:rowByCode.get(required).id,relation,allow_concurrent:allowConcurrent==='true'};
});

test('LAB catalog adapter requires the exact 61-course identity and a closed 67-edge graph',()=>{
  const result=validateAcademicCatalog(rows,relationships,versionId,approved);
  assert.equal(Object.keys(result).length,61);
  assert.equal(result[approved[0].code],rows[0].id);
  assert.throws(()=>validateAcademicCatalog(rows.slice(1),relationships,versionId,approved),/expected_61|missing_course/);
  const swapped=relationships.map((edge,index)=>index===0?{...edge,required_course_id:rows.find(row=>row.id!==edge.required_course_id&&row.id!==edge.course_id).id}:edge);
  assert.throws(()=>validateAcademicCatalog(rows,swapped,versionId,approved),/missing_relationship|unexpected_relationship|duplicate_relationship/);
});

test('academic progress uses an atomic server-side D1 RPC scoped to the student session',()=>{
  const db=readFileSync(new URL('../lib/db.ts',import.meta.url),'utf8');
  const schema=readFileSync(new URL('../d1/schema.sql',import.meta.url),'utf8');
  assert.match(db,/cbc_save_academic_progress/);
  assert.match(db,/ON CONFLICT\(student_id\) DO NOTHING/);
  assert.match(db,/WHERE id = \? AND active = 1/);
  assert.match(db,/student_course_state/);
  assert.match(schema,/CREATE TABLE IF NOT EXISTS student_course_state/);
  assert.match(schema,/CREATE TABLE IF NOT EXISTS student_curriculum_enrollments/);
});

test('academic progress conflicts use a non-retryable database error',()=>{
  const db=readFileSync(new URL('../lib/db.ts',import.meta.url),'utf8');
  assert.match(db,/academic_revision_conflict/);
  assert.match(db,/curriculum_version_conflict/);
  assert.match(db,/rpcError\('P0001'/);
});

test('curriculum UI keeps all three states visible and the API never accepts a student id',()=>{
  const ui=readFileSync(new URL('../components/AcademicCurriculumMap.tsx',import.meta.url),'utf8');
  const route=readFileSync(new URL('../app/api/student/course-state/route.ts',import.meta.url),'utf8');
  for(const label of ['لم أدرسه','قيد الدراسة','مكتمل بنجاح'])assert.match(ui,new RegExp(label));
  assert.match(route,/session\.student\.id/);
  assert.doesNotMatch(route,/body\?\.studentId|body\.studentId/);
  assert.match(route,/status:409/);
});

test('printed timetable omits room and notes columns',()=>{
  const ui=readFileSync(new URL('../components/AcademicScheduleSuggestions.tsx',import.meta.url),'utf8');
  assert.doesNotMatch(ui,/['"]القاعة['"]/);
  assert.doesNotMatch(ui,/['"]ملاحظات['"]/);
  assert.match(ui,/عرض المزيد/);
});
