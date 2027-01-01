import test from 'node:test';
import assert from 'node:assert/strict';
import {parseMeetingSlots,suggestSchedules} from '../lib/schedule-suggestions.ts';
const course=(code,credits,requirements=[],category='department_required')=>({code,name_ar:`مساق ${code}`,credits,requirements,category,delivery:'unspecified',review_flags:[],source_page:1});
const courses=[course('A',3),course('B',3),course('C',3,[{type:'passed',course:'A'}]),course('D',3,[{type:'concurrent',course:'E'}]),course('E',3),course('F',3),course('5001190',3,[],'university_elective_inferred'),course('5001193',3,[],'university_elective_inferred')];
// Synthetic sections represent *open* sections; unknown closure is tested explicitly below.
const section=(code,number,credits,day,start='8.30 AM',end='9.30 AM',closure='not_marked_closed')=>({courseCode:code,number,credits,notes:'',extra:'',closure,meetings:[{daysRaw:day,startRaw:start,endRaw:end,instructor:'',room:'',rowNumber:1}]});
const fixture=(sections,overrides={})=>({termLabel:'الفصل الدراسي الاول 2026 / 2027',retrievedAt:'2026-10-23T15:04:00Z',sourceUrl:'https://web2.aabu.edu.jo/nara/reg/MatProgram/mat_program_hash.jsp',courses:Object.entries(sections).map(([code,rows])=>({code,nameAr:`مساق ${code}`,sections:rows})),dataRowCount:1,parsedRowCount:1,unrecognizedRows:[],issues:[],validForRefresh:true,...overrides});
const prefs=(overrides={})=>({completed:[],current:[],track:null,termLabel:'الفصل الدراسي الاول 2026 / 2027',semester:'first',desiredCredits:12,now:'2026-10-23T16:00:00Z',...overrides});
const distinct=fixture({A:[section('A','1',3,'حد')],B:[section('B','1',3,'ثن')],C:[section('C','1',3,'ثل')],D:[section('D','1',3,'ربع')],E:[section('E','1',3,'خمس')],F:[section('F','1',3,'سبت')]});

test('Arabic meeting days and real times are parsed; uncertain midnight is excluded',()=>{
 const raw={daysRaw:'حد ثل',startRaw:'8.30 AM',endRaw:'2.30 PM',instructor:'د.',room:'مختبر',rowNumber:1};
 assert.deepEqual(parseMeetingSlots(raw)?.map(slot=>slot.day),[1,3]);
 assert.equal(parseMeetingSlots({...raw,startRaw:'12.00 AM'}),null);
 assert.equal(parseMeetingSlots({...raw,daysRaw:'غريب'}),null);
 assert.equal(parseMeetingSlots({...raw,endRaw:'7.30 AM'}),null);
});

test('regular suggestions require 12-18 credits, prior passes, and same-term partners',()=>{
 const result=suggestSchedules(courses,distinct,prefs());
 assert.equal(result.status,'ok');
 for(const option of result.options){
  assert.ok(option.credits>=12&&option.credits<=18);
  assert.ok(!option.choices.some(choice=>choice.courseCode==='C'));
  const codes=new Set(option.choices.map(choice=>choice.courseCode));
  if(codes.has('D'))assert.equal(codes.has('E'),true);
  assert.equal(option.attendanceDays.length,new Set(option.choices.flatMap(choice=>choice.slots.map(slot=>slot.day))).size);
 }
 assert.equal(suggestSchedules(courses,distinct,prefs({desiredCredits:19})).status,'no_valid_schedule');
});

test('summer limits, completion, current courses and track exclusion are applied',()=>{
 const summerTerm='الفصل الصيفي 2026 / 2027';
 const summer=suggestSchedules(courses,{...distinct,termLabel:summerTerm},prefs({termLabel:summerTerm,semester:'summer',desiredCredits:7,completed:['A'],current:['B']}));
 assert.equal(summer.status,'ok');
 assert.ok(summer.options.every(option=>option.credits>=4&&option.credits<=10));
 assert.ok(summer.options.every(option=>!option.choices.some(choice=>choice.courseCode==='A')));
 assert.ok(summer.options.every(option=>option.choices.some(choice=>choice.courseCode==='B')));
 const language=fixture({A:[section('A','1',3,'حد')],B:[section('B','1',3,'ثن')],F:[section('F','1',3,'ثل')],5001190:[section('5001190','1',3,'ربع')],5001193:[section('5001193','1',3,'خمس')]});
 const selected=suggestSchedules(courses,language,prefs({track:'german'}));
 assert.equal(selected.status,'ok');
 assert.ok(selected.options.every(option=>!option.choices.some(choice=>choice.courseCode==='5001193')));
 const studying=suggestSchedules(courses,language,prefs({current:['5001190']}));
 assert.ok(studying.options.every(option=>option.choices.some(choice=>choice.courseCode==='5001190')));
 assert.ok(studying.options.every(option=>!option.choices.some(choice=>choice.courseCode==='5001193')));
});

test('current courses are required in proposals and participate in conflict and credit checks',()=>{
 const rows=['A','B','C','D','E'].map(code=>course(code,3));
 const data=fixture({A:[section('A','1',3,'حد')],B:[section('B','1',3,'حد')],C:[section('C','1',3,'ثن')],D:[section('D','1',3,'ثل')],E:[section('E','1',3,'ربع')]});
 const result=suggestSchedules(rows,data,prefs({current:['B']}));
 assert.equal(result.status,'ok');
 assert.ok(result.options.every(option=>option.choices.some(choice=>choice.courseCode==='B')));
 assert.ok(result.options.every(option=>!option.choices.some(choice=>choice.courseCode==='A')));
 assert.ok(result.options.every(option=>option.credits>=12&&option.credits<=18));
});

test('semester limits cannot be changed independently of the published term',()=>{
 assert.deepEqual(suggestSchedules(courses,distinct,prefs({semester:'summer',desiredCredits:6})).reasons,['semester_type_mismatch']);
 assert.deepEqual(suggestSchedules(courses,distinct,prefs({unavailableWindows:[{day:1,start:800,end:700}]})).reasons,['invalid_time_preferences']);
});

test('OR concurrent alternatives and shared companions remain schedulable',()=>{
 const rows=[course('A',3,[{type:'any_of',options:[{type:'concurrent',course:'missing'},{type:'concurrent',course:'B'}]}]),course('B',3),course('C',3,[{type:'concurrent',course:'B'}]),course('D',3)];
 const data=fixture({A:[section('A','1',3,'حد')],B:[section('B','1',3,'ثن')],C:[section('C','1',3,'ثل')],D:[section('D','1',3,'ربع')]});
 const result=suggestSchedules(rows,data,prefs());
 assert.equal(result.status,'ok');
 assert.deepEqual(result.options[0].choices.map(c=>c.courseCode),['A','B','C','D']);
});

test('ranking evaluates beyond the first thirty valid schedules',()=>{
 const rows=['A','B','C','D'].map(code=>course(code,3));
 const data=fixture({A:Array.from({length:40},(_,i)=>section('A',String(i+1),3,'حد',i===39?'1.00 PM':'8.00 AM',i===39?'2.00 PM':'9.00 AM')),B:[section('B','1',3,'ثن')],C:[section('C','1',3,'ثل')],D:[section('D','1',3,'ربع')]});
 const result=suggestSchedules(rows,data,prefs({preferredPeriod:'afternoon'}));
 assert.equal(result.truncated,false);
 assert.equal(result.options[0].choices.find(c=>c.courseCode==='A').sectionNumber,'40');
});

test('gap and workload preferences rank meeting gaps and day span, not credits',()=>{
 const rows=['A','B','C','D'].map(code=>course(code,3));
 const data=fixture({A:[section('A','far',3,'حد','8.00 AM','9.00 AM'),section('A','near',3,'حد','10.00 AM','11.00 AM')],B:[section('B','1',3,'حد','11.00 AM','12.00 PM')],C:[section('C','1',3,'ثن')],D:[section('D','1',3,'ثل')]});
 const result=suggestSchedules(rows,data,prefs({reduceGaps:true,balanceWorkload:true}));
 assert.equal(result.options[0].choices.find(c=>c.courseCode==='A').sectionNumber,'near');
 assert.equal(result.options[0].gapMinutes,0);
 assert.equal(result.options[0].longestDayMinutes,120);
});

test('zero-credit required courses are considered even at the maximum credit load',()=>{
 const rows=[...['A','B','C','D','E','F'].map(code=>course(code,3)),course('Z',0)];
 const data=fixture(Object.fromEntries(rows.map((c,i)=>[c.code,[section(c.code,'1',c.credits,['حد','ثن','ثل','ربع','خمس','خمس','حد'][i],i>=5?'10.00 AM':'8.00 AM',i>=5?'11.00 AM':'9.00 AM')]])));
 const result=suggestSchedules(rows,data,prefs({desiredCredits:18,preferredCourses:['Z']}));
 assert.equal(result.options[0].credits,18);
 assert.ok(result.options[0].choices.some(c=>c.courseCode==='Z'));
});

test('conflicts, closed sections, unavailable days and malformed meetings cannot enter options',()=>{
 const snapshot=fixture({A:[section('A','1',3,'حد')],B:[section('B','1',3,'حد')],F:[section('F','1',3,'ثل')],E:[section('E','1',3,'ربع')],D:[section('D','1',3,'خمس',undefined,undefined,'closed')]});
 const result=suggestSchedules(courses,snapshot,prefs());
 assert.equal(result.status,'no_valid_schedule');
 const blocked=suggestSchedules(courses,distinct,prefs({unavailableDays:[1,2,3,4,5]}));
 assert.equal(blocked.status,'no_valid_schedule');
 const badTime=fixture({A:[section('A','1',3,'حد','12.00 AM','1.00 PM')],B:[section('B','1',3,'ثن')],F:[section('F','1',3,'ثل')],E:[section('E','1',3,'ربع')]});
 assert.equal(suggestSchedules(courses,badTime,prefs()).status,'no_valid_schedule');
});

test('empty, ambiguous, stale and wrong-term snapshots are rejected before suggesting',()=>{
 assert.equal(suggestSchedules(courses,fixture({}, {validForRefresh:false}),prefs()).status,'source_unusable');
 assert.deepEqual(suggestSchedules(courses,distinct,prefs({termLabel:'الفصل الدراسي الثاني 2026 / 2027'})).reasons,['academic_term_mismatch']);
 assert.deepEqual(suggestSchedules(courses,distinct,prefs({now:'2026-11-02T16:00:00Z'})).reasons,['timetable_snapshot_stale']);
});

test('ambiguous all-colleges snapshot is rejected rather than hiding meeting conflicts',async()=>{
 const {readFileSync}=await import('node:fs');
 const academic=JSON.parse(readFileSync(new URL('../data/aabu_nursing_curriculum_rules_2024_2025.json',import.meta.url),'utf8'));
 const published=JSON.parse(readFileSync(new URL('../data/aabu_gazette_curriculum_snapshot_2026_2027.json',import.meta.url),'utf8'));
 assert.equal(published.validForRefresh,false);
 assert.equal(published.unrecognizedRows.length,5);
 const result=suggestSchedules(academic.courses,published,prefs());
 assert.equal(result.status,'source_unusable');
 assert.equal(result.options.length,0);
});

test('complete nursing snapshot cannot invent missing general courses',async()=>{
 const {readFileSync}=await import('node:fs');
 const academic=JSON.parse(readFileSync(new URL('../data/aabu_nursing_curriculum_rules_2024_2025.json',import.meta.url),'utf8'));
 const published=JSON.parse(readFileSync(new URL('../data/aabu_gazette_nursing_snapshot_2026_2027.json',import.meta.url),'utf8'));
 assert.equal(published.validForRefresh,true);
 const result=suggestSchedules(academic.courses,published,prefs());
 assert.equal(result.status,'no_valid_schedule');
 assert.equal(result.options.length,0);
});

test('a missing continuation row makes a snapshot unusable, even when parsed rows look conflict free',()=>{
 const unsafe=fixture({A:[section('A','1',3,'حد')],B:[section('B','1',3,'ثن')],E:[section('E','1',3,'ثل')],F:[section('F','1',3,'ربع')]},{validForRefresh:false,dataRowCount:5,parsedRowCount:4,unrecognizedRows:[{rowNumber:5,reason:'Blank-code title differs from active course A.',cells:['','','','','','']} ]});
 assert.equal(suggestSchedules(courses,unsafe,prefs()).status,'source_unusable');
});

test('online meetings remain in conflict checks but are separate from listed-location days',()=>{
 const remote=section('A','1',3,'حد');remote.notes='عن بعد';remote.meetings[0].room='Online';
 const onsite=(code,day)=>{const row=section(code,'1',3,day);row.meetings[0].room='قاعة 1';return row};
 const snapshot=fixture({A:[remote],B:[onsite('B','ثن')],E:[onsite('E','ثل')],F:[onsite('F','ربع')]});
 const result=suggestSchedules(courses,snapshot,prefs());
 assert.equal(result.status,'ok');
 const option=result.options[0];
 assert.equal(option.attendanceDays.length,4);
 assert.equal(option.locationListedDays.length,3);
 assert.deepEqual(option.onlineDays,[1]);
});

test('Saturday offerings are excluded from every suggested timetable',()=>{
 const result=suggestSchedules(courses,distinct,prefs());
 assert.ok(result.options.every(option=>option.choices.every(choice=>choice.slots.every(slot=>slot.day!==0))));
 assert.ok(result.options.every(option=>!option.choices.some(choice=>choice.courseCode==='F')));
});

test('selected courses appear in every alternative and unavailable selections fail honestly',()=>{
 const result=suggestSchedules(courses,distinct,prefs({requiredCourses:['B']}));
 assert.equal(result.status,'ok');
 assert.ok(result.options.length>0);
 assert.ok(result.options.every(option=>option.choices.some(choice=>choice.courseCode==='B')));
 const absent=suggestSchedules(courses,distinct,prefs({requiredCourses:['F']}));
 assert.equal(absent.status,'no_valid_schedule');
 assert.deepEqual(absent.reasons,['selected_courses_unavailable']);
 const completed=suggestSchedules(courses,distinct,prefs({requiredCourses:['A'],completed:['A']}));
 assert.deepEqual(completed.reasons,['selected_courses_unavailable']);
});

test('unknown closure is non-schedulable while explicitly open sections remain eligible',()=>{
 const plain=['A','B','C','D'].map(code=>course(code,3));
 const unknown=fixture({A:[section('A','1',3,'حد','8.00 AM','9.00 AM','unknown')],B:[section('B','1',3,'ثن')],C:[section('C','1',3,'ثل')],D:[section('D','1',3,'ربع')]});
 const blocked=suggestSchedules(plain,unknown,prefs());
 assert.equal(blocked.status,'no_valid_schedule');
 assert.ok(blocked.options.every(option=>!option.choices.some(choice=>choice.courseCode==='A')));
 const open=fixture({A:[section('A','1',3,'حد')],B:[section('B','1',3,'ثن')],C:[section('C','1',3,'ثل')],D:[section('D','1',3,'ربع')]});
 assert.equal(suggestSchedules(plain,open,prefs()).status,'ok');
});

test('scheduler staleness uses the real clock when no fixed now is supplied',()=>{
 const plain=['A','B','C','D'].map(code=>course(code,3));
 const old=fixture({A:[section('A','1',3,'حد')]},{retrievedAt:new Date(Date.now()-10*24*60*60*1000).toISOString()});
 const result=suggestSchedules(plain,old,prefs({now:undefined}));
 assert.equal(result.status,'source_unusable');
 assert.deepEqual(result.reasons,['timetable_snapshot_stale']);
 const fresh=fixture({A:[section('A','1',3,'حد')],B:[section('B','1',3,'ثن')],C:[section('C','1',3,'ثل')],D:[section('D','1',3,'ربع')]},{retrievedAt:new Date(Date.now()-60*60*1000).toISOString()});
 assert.equal(suggestSchedules(plain,fresh,prefs({now:undefined})).status,'ok');
});

test('shared degree category caps block over-cap elective scheduling',()=>{
 const rows=[course('A',3,[],'department_required'),course('B',3,[],'department_required'),course('C',3,[],'department_required'),course('D',3,[],'department_required'),course('E1',3,[],'department_elective'),course('E2',3,[],'department_elective')];
 const data=fixture({A:[section('A','1',3,'حد')],B:[section('B','1',3,'ثن')],C:[section('C','1',3,'ثل')],D:[section('D','1',3,'ربع')],E2:[section('E2','1',3,'خمس')]});
 const result=suggestSchedules(rows,data,prefs({completed:['E1']}));
 assert.equal(result.status,'ok');
 assert.ok(result.options.length>0);
 assert.ok(result.options.every(option=>!option.choices.some(choice=>choice.courseCode==='E2')),'E2 must be excluded once the 3-credit elective cap is met by E1');
});

