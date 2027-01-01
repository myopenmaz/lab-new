import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {completedCredits,requirementCourses,validateTerm} from '../lib/academic-planner.ts';
import {suggestSchedules} from '../lib/schedule-suggestions.ts';

const source=JSON.parse(readFileSync(new URL('../data/aabu_nursing_curriculum_rules_2024_2025.json',import.meta.url),'utf8'));
const termLabel='الفصل الدراسي الاول 2026 / 2027';
const course=(code,requirements=[])=>({code,name_ar:`مساق ${code}`,credits:3,category:'department_required',delivery:'unspecified',requirements,review_flags:[],source_page:1});
const section=(code,number,day,start,end,extra={})=>({courseCode:code,number,credits:3,notes:'',extra:'',closure:'not_marked_closed',meetings:[{daysRaw:day,startRaw:start,endRaw:end,instructor:'',room:'قاعة اختبار',rowNumber:1}],...extra});
const snapshot=rows=>({termLabel,retrievedAt:'2026-10-25T15:30:00Z',sourceUrl:'local-synthetic-fixture',validForRefresh:true,courses:Object.entries(rows).map(([code,sections])=>({code,nameAr:`مساق ${code}`,sections})),dataRowCount:1,parsedRowCount:1,unrecognizedRows:[],issues:[]});
const preferences=(extra={})=>({completed:[],current:[],track:null,termLabel,semester:'first',desiredCredits:12,now:'2026-10-25T15:31:00Z',...extra});

test('approved source has 132 selected credits, distinct identities, and documented relationship targets',()=>{
 const byCode=new Map(source.courses.map(row=>[row.code,row]));
 assert.equal(source.courses.length,61);
 assert.equal(byCode.size,61);
 assert.equal(Object.values(source.categories).reduce((total,item)=>total+item.required_credits,0),132);
 assert.equal(source.document.degree_required_credits,132);
 for(const row of source.courses){
  assert.ok(source.categories[row.category],row.code);
  for(const rule of row.requirements)for(const code of requirementCourses(rule)){
   assert.ok(byCode.has(code),`${row.code} -> ${code}`);
   assert.notEqual(code,row.code);
  }
 }
 const completed=new Set(source.courses.map(row=>row.code).filter(code=>!['5001193','5001194','5001195'].includes(code)));
 assert.equal(completedCredits(source.courses,completed),132);
 assert.equal(completedCredits(source.courses,new Set(['1301099','1302099','0901099'])),0);
});

test('strict prior-pass prerequisites have no impossible dependency cycle',()=>{
 const byCode=new Map(source.courses.map(row=>[row.code,row]));
 const strictDependencies=rule=>rule.type==='passed'?[rule.course]:rule.type==='any_of'?rule.options.flatMap(strictDependencies):[];
 const visiting=new Set(),visited=new Set();
 function visit(code){
  assert.ok(!visiting.has(code),`prior-pass cycle at ${code}`);
  if(visited.has(code))return;
  visiting.add(code);
  for(const dependency of byCode.get(code).requirements.flatMap(strictDependencies))visit(dependency);
  visiting.delete(code);visited.add(code);
 }
 for(const code of byCode.keys())visit(code);
});

test('all returned options satisfy an independent academic and meeting-conflict check',()=>{
 const rows=[course('A'),course('B'),course('C',[{type:'passed',course:'A'}]),course('D'),course('E')];
 const data=snapshot({A:[section('A','1','حد','8.00 AM','9.00 AM')],B:[section('B','1','حد','8.30 AM','9.30 AM'),section('B','2','ثن','8.00 AM','9.00 AM')],C:[section('C','1','ثل','9.00 AM','10.00 AM')],D:[section('D','1','ربع','9.00 AM','10.00 AM')],E:[section('E','1','خمس','9.00 AM','10.00 AM')]});
 const result=suggestSchedules(rows,data,preferences({preferredCourses:['C']}));
 assert.equal(result.status,'ok');
 for(const option of result.options){
  const codes=new Set(option.choices.map(choice=>choice.courseCode));
  assert.equal(validateTerm(rows,new Set(),codes).valid,true);
  assert.ok(option.credits>=12&&option.credits<=18);
  assert.ok(!codes.has('C'));
  const slots=option.choices.flatMap(choice=>choice.slots);
  assert.ok(slots.every(slot=>slot.day!==0));
  for(let i=0;i<slots.length;i++)for(let j=i+1;j<slots.length;j++){
   assert.ok(slots[i].day!==slots[j].day||slots[i].end<=slots[j].start||slots[j].end<=slots[i].start);
  }
 }
});

test('section alternatives yield more than three valid options and preserve score order',()=>{
 const rows=['A','B','C','D'].map(code=>course(code));
 const data=snapshot({A:[section('A','early','حد','8.00 AM','9.00 AM'),section('A','late','حد','1.00 PM','2.00 PM')],B:[section('B','early','ثن','8.00 AM','9.00 AM'),section('B','late','ثن','1.00 PM','2.00 PM')],C:[section('C','1','ثل','8.00 AM','9.00 AM')],D:[section('D','1','ربع','8.00 AM','9.00 AM')]});
 const result=suggestSchedules(rows,data,preferences({preferredPeriod:'afternoon'}));
 assert.equal(result.status,'ok');
 assert.equal(result.options.length,4);
 assert.ok(result.options.every((option,index)=>index===0||result.options[index-1].score>=option.score));
 assert.equal(result.options[0].choices.filter(choice=>choice.sectionNumber==='late').length,2);
});

test('missing offerings, unmet prerequisites, Saturday-only sections and excessive load never become invented options',()=>{
 const rows=[course('A'),course('B'),course('C'),course('D',[{type:'passed',course:'X'}]),course('X')];
 const data=snapshot({A:[section('A','1','حد','8.00 AM','9.00 AM')],B:[section('B','1','ثن','8.00 AM','9.00 AM')],C:[section('C','1','سبت','8.00 AM','9.00 AM')],D:[section('D','1','ثل','8.00 AM','9.00 AM')]});
 assert.equal(suggestSchedules(rows,data,preferences()).status,'no_valid_schedule');
 assert.equal(suggestSchedules(rows,data,preferences({desiredCredits:19})).status,'no_valid_schedule');
 assert.equal(suggestSchedules(rows,data,preferences({desiredCredits:11})).status,'no_valid_schedule');
});

test('a section whose course code contradicts its offering cannot be relabeled as that course',()=>{
 const rows=['A','B','C','D'].map(code=>course(code));
 const data=snapshot({A:[section('OTHER','1','حد','8.00 AM','9.00 AM')],B:[section('B','1','ثن','8.00 AM','9.00 AM')],C:[section('C','1','ثل','8.00 AM','9.00 AM')],D:[section('D','1','ربع','8.00 AM','9.00 AM')]});
 const result=suggestSchedules(rows,data,preferences());
 assert.equal(result.status,'no_valid_schedule');
 assert.equal(result.options.length,0);
});

test('mixed tracks and conflicting current/completed statuses fail before preferences',()=>{
 const rows=['A','B','C','D','5001190','5001193'].map(code=>course(code));
 const data=snapshot(Object.fromEntries(rows.map((row,index)=>[row.code,[section(row.code,'1',['حد','ثن','ثل','ربع','خمس','خمس'][index],'8.00 AM','9.00 AM')]])));
 assert.deepEqual(suggestSchedules(rows,data,preferences({completed:['A'],current:['A'],preferredCourses:['A']})).reasons,['conflicting_student_status']);
 assert.deepEqual(suggestSchedules(rows,data,preferences({completed:['5001190','5001193']})).reasons,['mixed_language_tracks']);
});

test('partial and fully completed study plans use only remaining eligible offerings',()=>{
 const rows=[course('A'),course('B'),course('C',[{type:'passed',course:'A'}]),course('D'),course('E'),course('F')];
 const data=snapshot({A:[section('A','1','حد','8.00 AM','9.00 AM')],B:[section('B','1','ثن','8.00 AM','9.00 AM')],C:[section('C','1','ثل','8.00 AM','9.00 AM')],D:[section('D','1','ربع','8.00 AM','9.00 AM')],E:[section('E','1','خمس','8.00 AM','9.00 AM')],F:[section('F','1','حد','10.00 AM','11.00 AM')]});
 const partial=suggestSchedules(rows,data,preferences({completed:['A'],current:['B']}));
 assert.equal(partial.status,'ok');
 assert.ok(partial.options.every(option=>option.choices.some(choice=>choice.courseCode==='B')));
 assert.ok(partial.options.every(option=>!option.choices.some(choice=>choice.courseCode==='A')));
 assert.ok(partial.options.every(option=>option.credits>=12&&option.credits<=18));
 const complete=suggestSchedules(rows,data,preferences({completed:rows.map(row=>row.code)}));
 assert.equal(complete.status,'no_valid_schedule');
 assert.deepEqual(complete.reasons,['no_offered_eligible_courses']);
});

test('avoiding long days measures time on campus from first to last class',()=>{
 const rows=['A','B','C','D'].map(code=>course(code));
 const data=snapshot({A:[section('A','spread','حد','8.00 AM','9.00 AM'),section('A','compact','حد','12.00 PM','1.00 PM')],B:[section('B','1','حد','1.00 PM','2.00 PM')],C:[section('C','1','ثن','8.00 AM','9.00 AM')],D:[section('D','1','ثل','8.00 AM','9.00 AM')]});
 const result=suggestSchedules(rows,data,preferences({reduceGaps:false,balanceWorkload:true}));
 assert.equal(result.status,'ok');
 assert.equal(result.options[0].choices.find(choice=>choice.courseCode==='A').sectionNumber,'compact');
 assert.equal(result.options[1].longestDayMinutes,360);
});

