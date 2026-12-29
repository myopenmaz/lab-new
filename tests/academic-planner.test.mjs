import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {completedCredits,evaluateCourse,possibleBundle,requirementCourses,trackConflict,validateTerm} from '../lib/academic-planner.ts';
const data=JSON.parse(readFileSync(new URL('../data/aabu_nursing_curriculum_rules_2024_2025.json',import.meta.url),'utf8'));
const courses=data.courses;
const byCode=new Map(courses.map(c=>[c.code,c]));
const set=(...codes)=>new Set(codes);
const can=(code,passed=[],sameTerm=[code],track=null)=>evaluateCourse(byCode.get(code),set(...passed),set(...sameTerm),track).eligible;

test('reference package has consistent identities, links and credit selections',()=>{
 assert.equal(courses.length,61);
 assert.equal(byCode.size,61);
 assert.equal(data.document.degree_required_credits,132);
 for(const course of courses){
  assert.match(course.code,/^\d+$/);
  assert.ok(course.name_ar.length>0);
  assert.ok(data.categories[course.category]);
  for(const rule of course.requirements)for(const code of requirementCourses(rule))assert.ok(byCode.has(code),`${course.code} -> ${code}`);
 }
 assert.equal(Object.values(data.categories).reduce((n,c)=>n+c.required_credits,0),132);
 assert.equal(18+9+19+83+3,132);
});

test('new student may choose entry courses, but no clinical course alone',()=>{
 assert.equal(can('1001110'),true);
 assert.equal(can('5001121'),true);
 assert.equal(can('1001113'),false);
 assert.equal(can('1001225'),false);
 assert.equal(can('1301099'),false); // placement result is unknown
});

test('Fundamentals pair requires prior biology and Fundamentals 1',()=>{
 assert.equal(can('1001111',['404101','1001110'],['1001111']),false);
 assert.equal(validateTerm(courses,set('404101','1001110'),set('1001111','1001113')).valid,true);
 assert.equal(validateTerm(courses,set('1001110'),set('1001111','1001113')).valid,false);
});

test('Adult Health theory and clinical require their distinct prior courses and same-term pair',()=>{
 const prior=['1001111','1001113','1001115'];
 const term=['1001224','1001225','1001202'];
 assert.equal(validateTerm(courses,set(...prior),set(...term)).valid,false); // 1001202 needs prior physiology
 assert.equal(validateTerm(courses,set(...prior,'1001105'),set(...term)).valid,true);
 assert.equal(can('1001224',[...prior,'1001202']),false); // missing clinical partner
 assert.equal(validateTerm(courses,set('1001111','1001202'),set('1001224','1001225')).valid,false); // clinical prior missing
});

test('Maternal/Child and community AND requirements remain distinct',()=>{
 assert.equal(can('1001331',['1001227']),false);
 assert.equal(can('1001331',['1001227'],['1001331','1001332']),true);
 assert.equal(can('1001444',['1001332'],['1001444','1001445']),false);
 assert.equal(can('1001444',['1001332','1001336'],['1001444','1001445']),true);
});

test('OR and uncertain registrar exception are conservative',()=>{
 assert.equal(can('1001442',['1001331'],['1001442','1001443']),true);
 assert.equal(can('1001442',['1001335'],['1001442','1001443']),true);
 assert.equal(can('1001442',[],['1001442','1001443']),false);
 assert.equal(can('1001448'),false);
 assert.equal(can('1001448',['1001445']),true);
 assert.equal(can('1001453',[],['1001453','1001331']),false); // ambiguous concurrent wording
 assert.equal(can('1001453',['1001331']),true);
});

test('language tracks never mix; mandatory English 1 is allowed with German',()=>{
 assert.equal(trackConflict(set('5001190','5001121'),set('5001193')),true);
 assert.equal(trackConflict(set('5001190','5001121'),set('5001191')),false);
 assert.equal(can('5001193',['5001121'],['5001193'],'german'),false);
 assert.equal(can('5001191',['5001190'],['5001191'],'german'),true);
 assert.equal(can('5001193',['5001121'],['5001193'],'english'),true);
 assert.equal(trackConflict(set('5001190','5001193'),set()),true);
 assert.equal(trackConflict(set(),set('5001193'),'german'),true); // current English locks German view
});

test('candidate bundle includes concurrent partners but cannot bypass strict prior pass',()=>{
 const valid=possibleBundle(byCode.get('1001111'),courses,set('404101','1001110'));
 assert.equal(valid.possible,true);
 assert.deepEqual(new Set(valid.courses),set('1001111','1001113'));
 const invalid=possibleBundle(byCode.get('1001224'),courses,set('1001111'));
 assert.equal(invalid.possible,false);
});

test('completed degree credits exclude remedials and cap elective choices',()=>{
 assert.equal(completedCredits(courses,set('1301099','5001128')),0);
 assert.equal(completedCredits(courses,set('5001190','5001191','5001192','5001193','5001194','5001195')),0); // mixed record needs registrar review
});

