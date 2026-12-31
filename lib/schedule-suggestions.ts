/** Conservative, local-only suggestions from a validated public timetable snapshot. */
import {DEGREE_CATEGORY_CAPS,ruleMet,trackConflict,validateTerm,type AcademicCourse,type Track} from './academic-planner.ts';
import {semesterFromTermLabel,type GazetteMeeting,type GazetteParseResult,type GazetteSection} from './gazette-parser.ts';

export type Day=0|1|2|3|4|5;
export type Slot={day:Day;start:number;end:number;instructor:string;room:string;mode?:'online'|'location_listed'|'unknown'};
export type ScheduleChoice={courseCode:string;courseName:string;sectionNumber:string;credits:number;delivery:string;slots:Slot[];seatStatus:'unverified'};
export type ScheduleOption={choices:ScheduleChoice[];credits:number;attendanceDays:Day[];locationListedDays:Day[];onlineDays:Day[];unknownLocationDays:Day[];gapMinutes:number;longestDayMinutes:number;score:number};
export type SchedulePreferences={
 completed:string[];current:string[];track:Track;termLabel:string;semester:'first'|'second'|'summer';
 desiredCredits:number;preferredCourses?:string[];requiredCourses?:string[];unavailableDays?:Day[];
 unavailableWindows?:{day:Day;start:number;end:number}[];preferredPeriod?:'morning'|'afternoon'|null;
 preferredDays?:Day[];preferredAttendanceDays?:number;reduceGaps?:boolean;balanceWorkload?:boolean;
 now?:string;maxSearchNodes?:number;
};
export type SuggestionResult={status:'ok'|'no_valid_schedule'|'no_verified_schedule_found'|'source_unusable';options:ScheduleOption[];reasons:string[];searchedNodes:number;truncated:boolean;sourceRetrievedAt:string};
const DAY_NAMES:Record<string,Day>={سبت:0,حد:1,ثن:2,ثل:3,ربع:4,خمس:5};
/**
 * Weekend/non-instructional day exclusion for the nursing planner. Day index 0
 * is السبت (Saturday). The verified nursing sections run Sunday–Thursday and the
 * LAB conservatively treats Saturday meetings as non-schedulable: a section that
 * contains any Saturday meeting is rejected as a whole rather than silently
 * dropping that meeting. This is a deliberate LAB scheduling policy (enforced by
 * tests), not a parser limitation — the wider university source does contain
 * Saturday rows for other faculties, and the policy should be revisited if
 * verified Saturday nursing sections are published. Friday has no Day index.
 */
const EXCLUDED_WEEKEND_DAYS:ReadonlySet<Day>=new Set([0]);
/**
 * Per-category degree credit ceilings. Shared with the planner's completed
 * credit summary via DEGREE_CATEGORY_CAPS so scheduler and degree audit agree.
 */
const CATEGORY_CAPS:Record<string,number>=DEGREE_CATEGORY_CAPS;
const overlap=(a:{start:number;end:number},b:{start:number;end:number})=>a.start<b.end&&b.start<a.end;

/** Unknown abbreviations and dubious midnight rows are withheld for source review. */
export function parseMeetingSlots(meeting:GazetteMeeting):Slot[]|null{
 const days=meeting.daysRaw.trim().split(/\s+/).map(token=>DAY_NAMES[token]);
 if(!days.length||days.some(day=>day===undefined)||new Set(days).size!==days.length)return null;
 const parseTime=(raw:string):number|null=>{
  const match=/^(\d{1,2})[.:](\d{2})\s*(AM|PM)$/i.exec(raw.trim());
  if(!match)return null;
  const hour=Number(match[1]),minute=Number(match[2]),period=match[3].toUpperCase();
  if(hour<1||hour>12||minute>59||hour===12&&period==='AM')return null;
  return (hour%12+(period==='PM'?12:0))*60+minute;
 };
 const start=parseTime(meeting.startRaw),end=parseTime(meeting.endRaw);
 if(start===null||end===null||end<=start||end-start>12*60)return null;
 return days.map(day=>({day,start,end,instructor:meeting.instructor,room:meeting.room}));
}

function sectionChoice(course:AcademicCourse,section:GazetteSection):ScheduleChoice|null{
 // Only sections explicitly observed as open/not-closed are schedulable. Both
 // 'closed' and 'unknown' (status column commented out and no closure note) are
 // non-schedulable: an unverified seat status must never be treated as open.
 if(section.courseCode!==course.code||section.closure!=='not_marked_closed'||section.credits!==course.credits||!section.meetings.length)return null;
 const slots:Slot[]=[];
 for(const meeting of section.meetings){
  const parsed=parseMeetingSlots(meeting);
  if(!parsed||parsed.some(slot=>EXCLUDED_WEEKEND_DAYS.has(slot.day)))return null;
  for(const slot of parsed){
   if(slots.some(existing=>existing.day===slot.day&&overlap(existing,slot)))return null;
   const mode=/عن\s*بعد/.test(section.notes)||/online/i.test(slot.room)?'online':slot.room.trim()?'location_listed':'unknown';
   slots.push({...slot,mode});
  }
 }
 return {courseCode:course.code,courseName:course.name_ar,sectionNumber:section.number,credits:course.credits,delivery:course.delivery,slots,seatStatus:'unverified'};
}

export function scheduleMetrics(choices:ScheduleChoice[]){
 let gapMinutes=0,longestDayMinutes=0;
 for(let day=0;day<6;day++){
  const slots=choices.flatMap(choice=>choice.slots).filter(slot=>slot.day===day).sort((a,b)=>a.start-b.start);
  for(let i=1;i<slots.length;i++)gapMinutes+=Math.max(0,slots[i].start-slots[i-1].end);
  if(slots.length)longestDayMinutes=Math.max(longestDayMinutes,slots[slots.length-1].end-slots[0].start);
 }
 return {gapMinutes,longestDayMinutes};
}

function fits(choice:ScheduleChoice,existing:ScheduleChoice[],preferences:SchedulePreferences):boolean{
 const blockedDays=new Set(preferences.unavailableDays||[]);
 return choice.slots.every(slot=>!blockedDays.has(slot.day)
  &&!(preferences.unavailableWindows||[]).some(window=>window.day===slot.day&&overlap(slot,window))
  &&existing.every(other=>other.slots.every(old=>old.day!==slot.day||!overlap(slot,old))));
}

function scoreChoices(choices:ScheduleChoice[],preferences:SchedulePreferences,credits:number):number{
 const preferred=new Set(preferences.preferredCourses||[]);
 const days=new Set(choices.flatMap(choice=>choice.slots.map(slot=>slot.day)));
 const period=preferences.preferredPeriod;
 const periodPenalty=period?choices.flatMap(choice=>choice.slots).filter(slot=>period==='morning'?slot.start>=12*60:slot.start<12*60).length:0;
 const metrics=scheduleMetrics(choices);
 const dayPenalty=preferences.preferredAttendanceDays===undefined?days.size:Math.abs(days.size-preferences.preferredAttendanceDays);
 const unwantedDays=preferences.preferredDays?.length?[...days].filter(day=>!preferences.preferredDays!.includes(day)).length:0;
 return choices.filter(choice=>preferred.has(choice.courseCode)).length*100
  -Math.abs(credits-preferences.desiredCredits)*20-dayPenalty*2-periodPenalty-unwantedDays*3
  -(preferences.reduceGaps?metrics.gapMinutes/60:0)
  -(preferences.balanceWorkload?metrics.longestDayMinutes/60:0);
}

export function suggestSchedules(courses:AcademicCourse[],snapshot:GazetteParseResult,preferences:SchedulePreferences):SuggestionResult{
 const reasons:string[]=[];
 const empty=(status:SuggestionResult['status'],searchedNodes=0,truncated=false):SuggestionResult=>({status,options:[],reasons,sourceRetrievedAt:snapshot.retrievedAt,searchedNodes,truncated});
 const now=Date.parse(preferences.now||new Date().toISOString()),retrieved=Date.parse(snapshot.retrievedAt);
 if(!snapshot.validForRefresh||!snapshot.courses.length){reasons.push('timetable_snapshot_invalid');return empty('source_unusable')}
 if(snapshot.termLabel!==preferences.termLabel){reasons.push('academic_term_mismatch');return empty('source_unusable')}
 const sourceSemester=semesterFromTermLabel(snapshot.termLabel);
 if(sourceSemester!==preferences.semester){reasons.push('semester_type_mismatch');return empty('source_unusable')}
 if(!Number.isFinite(now)||!Number.isFinite(retrieved)||retrieved>now+5*60*1000||now-retrieved>7*24*60*60*1000){reasons.push('timetable_snapshot_stale');return empty('source_unusable')}
 const limits=preferences.semester==='summer'?{min:4,max:10}:{min:12,max:18};
 const validDay=(day:number)=>Number.isInteger(day)&&day>=0&&day<=5;
 if([...(preferences.unavailableDays||[]),...(preferences.preferredDays||[])].some(day=>!validDay(day))
  ||(preferences.unavailableWindows||[]).some(w=>!validDay(w.day)||!Number.isInteger(w.start)||!Number.isInteger(w.end)||w.start<0||w.end>1440||w.start>=w.end)
  ||preferences.preferredAttendanceDays!==undefined&&(!Number.isInteger(preferences.preferredAttendanceDays)||preferences.preferredAttendanceDays<1||preferences.preferredAttendanceDays>6)){
  reasons.push('invalid_time_preferences');return empty('no_valid_schedule');
 }
 if(!Number.isInteger(preferences.desiredCredits)||preferences.desiredCredits<limits.min||preferences.desiredCredits>limits.max){reasons.push('desired_credits_out_of_range');return empty('no_valid_schedule')}
 const byCode=new Map(courses.map(course=>[course.code,course]));
 const completed=new Set(preferences.completed),current=new Set(preferences.current);
 if([...completed,...current].some(code=>!byCode.has(code))){reasons.push('unknown_student_course');return empty('no_valid_schedule')}
 if([...current].some(code=>completed.has(code))){reasons.push('conflicting_student_status');return empty('no_valid_schedule')}
 if(trackConflict(new Set([...completed,...current]),new Set(),preferences.track)){reasons.push('mixed_language_tracks');return empty('no_valid_schedule')}
 const requested=new Set(preferences.requiredCourses||[]);
 if([...requested].some(code=>!byCode.has(code)||completed.has(code))){reasons.push('selected_courses_unavailable');return empty('no_valid_schedule')}
 const required=new Set([...current,...requested]);
 const offerings=new Map(snapshot.courses.map(course=>[course.code,course]));
 const categoryCompleted:Record<string,number>={};
 for(const course of courses)if(completed.has(course.code))categoryCompleted[course.category]=(categoryCompleted[course.category]||0)+course.credits;
 const sectionOptions=new Map<string,ScheduleChoice[]>();
 for(const course of courses){
  const gazette=offerings.get(course.code);
  if(!gazette||completed.has(course.code)||course.category==='remedial_outside_plan')continue;
  if(trackConflict(new Set([...completed,...current]),new Set([course.code]),preferences.track))continue;
  if(CATEGORY_CAPS[course.category]!==undefined&&categoryCompleted[course.category]>=CATEGORY_CAPS[course.category])continue;
  const choices=gazette.sections.map(section=>sectionChoice(course,section)).filter((choice):choice is ScheduleChoice=>!!choice);
  if(choices.length)sectionOptions.set(course.code,choices);
 }
 const preferred=new Set(preferences.preferredCourses||[]);
 // Prune impossible prior passes and unavailable companions to a fixed point.
 // Keep all OR alternatives; selecting one early can hide valid schedules.
 for(let pass=0;pass<courses.length;pass++){
  const possible=new Set(sectionOptions.keys());
  let removed=false;
  for(const code of possible){
   if(!byCode.get(code)!.requirements.every(rule=>ruleMet(rule,completed,possible))){sectionOptions.delete(code);removed=true}
  }
  if(!removed)break;
 }
 const units=[...sectionOptions.keys()].map(code=>[code]).sort((a,b)=>{
  const ar=a.filter(code=>required.has(code)).length,br=b.filter(code=>required.has(code)).length;
  if(ar!==br)return br-ar;
  const ap=a.filter(code=>preferred.has(code)).length,bp=b.filter(code=>preferred.has(code)).length;
  return bp-ap||a.length-b.length||a.join(',').localeCompare(b.join(','));
 });
 if([...required].some(code=>!sectionOptions.has(code))){reasons.push('selected_courses_unavailable');return empty('no_valid_schedule')}
 if(!units.length){reasons.push('no_offered_eligible_courses');return empty('no_valid_schedule')}
 const maxNodes=Number.isFinite(preferences.maxSearchNodes)?Math.min(Math.max(Math.floor(preferences.maxSearchNodes!),100),100000):30000;
 let searchedNodes=0,truncated=false;
 const found=new Map<string,ScheduleOption>();
 const add=(choices:ScheduleChoice[],credits:number)=>{
  const codes=new Set(choices.map(choice=>choice.courseCode));
  if([...required].some(code=>!codes.has(code)))return;
  if(trackConflict(new Set([...completed,...current]),codes,preferences.track))return;
  if(!validateTerm(courses,completed,codes,preferences.track).valid)return;
  const sums={...categoryCompleted};
  for(const choice of choices){const category=byCode.get(choice.courseCode)!.category;sums[category]=(sums[category]||0)+choice.credits}
  if(Object.entries(CATEGORY_CAPS).some(([category,cap])=>(sums[category]||0)>cap))return;
  const ordered=[...choices].sort((a,b)=>a.courseCode.localeCompare(b.courseCode));
  const key=ordered.map(choice=>choice.courseCode+'/'+choice.sectionNumber).join('|');
  const allSlots=ordered.flatMap(choice=>choice.slots);
  const daysFor=(mode?:Slot['mode'])=>[...new Set(allSlots.filter(slot=>mode===undefined||slot.mode===mode).map(slot=>slot.day))].sort() as Day[];
  const option={choices:ordered,credits,attendanceDays:daysFor(),locationListedDays:daysFor('location_listed'),onlineDays:daysFor('online'),unknownLocationDays:daysFor('unknown'),...scheduleMetrics(ordered),score:scoreChoices(ordered,preferences,credits)};
  found.set(key,option);
  if(found.size>60){const worst=[...found.entries()].sort((a,b)=>a[1].score-b[1].score||b[0].localeCompare(a[0]))[0];found.delete(worst[0])}
 };
 const visit=(index:number,choices:ScheduleChoice[],credits:number):void=>{
  if(searchedNodes++>=maxNodes){truncated=true;return}
  const possible=new Set([...choices.map(choice=>choice.courseCode),...units.slice(index).flat()]);
  if(choices.some(choice=>!byCode.get(choice.courseCode)!.requirements.every(rule=>ruleMet(rule,completed,possible))))return;
  if(credits>=limits.min)add(choices,credits);
  if(index>=units.length)return;
  const unit=units[index];
  if(unit.every(code=>!choices.some(choice=>choice.courseCode===code))){
   const choose=(position:number,picked:ScheduleChoice[]):void=>{
    if(truncated)return;
    if(position===unit.length){visit(index+1,[...choices,...picked],credits+picked.reduce((sum,choice)=>sum+choice.credits,0));return}
    const code=unit[position];
    for(const choice of sectionOptions.get(code)||[]){
     const nextCredits=credits+picked.reduce((sum,item)=>sum+item.credits,0)+choice.credits;
     if(nextCredits>limits.max)continue;
     if(fits(choice,[...choices,...picked],preferences))choose(position+1,[...picked,choice]);
    }
   };
   choose(0,[]);
  }
  if(!truncated)visit(index+1,choices,credits);
 };
 visit(0,[],0);
 const ranked=[...found.values()].sort((a,b)=>b.score-a.score||a.choices.map(choice=>choice.courseCode).join(',').localeCompare(b.choices.map(choice=>choice.courseCode).join(',')));
 const options=ranked;
 if(!options.length)reasons.push(truncated?'search_limit_reached':'no_nonconflicting_schedule_within_credit_limits');
 if(truncated)reasons.push('search_incomplete');
 return {status:options.length?'ok':truncated?'no_verified_schedule_found':'no_valid_schedule',options,reasons,sourceRetrievedAt:snapshot.retrievedAt,searchedNodes,truncated};
}

