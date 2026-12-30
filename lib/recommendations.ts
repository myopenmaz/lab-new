import {dbAdmin} from './db';
import {eligibility,type StudyStatus} from './course-navigator';

type AnyRow=Record<string,any>;
type Stats={sum:number,count:number,favorites:number};

const COMPLEMENTS:Record<string,string[]>={
  summary:['transcript','previous_years','suggested'],
  transcript:['summary','previous_years','suggested'],
  previous_years:['summary','transcript','suggested'],
  suggested:['summary','transcript','previous_years'],
  slides:['summary','transcript'],
  notes:['summary','transcript'],
  references:['summary','transcript']
};

function courseOf(r:AnyRow){
  const c=Array.isArray(r?.courses)?r.courses[0]:r?.courses;
  return c||null;
}
function dayAge(value:string){
  const ms=Date.now()-new Date(value||0).getTime();
  return Number.isFinite(ms)?Math.max(0,ms/86400000):9999;
}
function chapterKey(courseId:string,chapter:unknown){
  return `${courseId}::${String(chapter||'').trim().toLowerCase()}`;
}
function enrich(r:AnyRow,stats:Map<string,Stats>,reason:string,score:number){
  const s=stats.get(r.id)||{sum:0,count:0,favorites:0};
  return {
    ...r,
    average_rating:s.count?s.sum/s.count:0,
    rating_count:s.count,
    favorite_count:s.favorites,
    recommendation_reason:reason,
    recommendation_score:Math.round(score*10)/10
  };
}
function globalScore(r:AnyRow,s:Stats){
  const rating=s.count?(s.sum/s.count)*4:0;
  const downloads=Math.min(14,Math.log2(Number(r.download_count||0)+1)*3);
  const favorites=Math.min(12,s.favorites*1.5);
  const recency=Math.max(0,12-dayAge(r.created_at)/7);
  return rating+downloads+favorites+recency;
}

export async function recommendationBundle(studentId:string){
  const sb=dbAdmin();
  const resourcesR=await sb.from('resources')
    .select('id,course_id,chapter,type,original_filename,contributor_name,created_at,download_count,courses(name,slug,published,archived_at)')
    .eq('published',true).is('archived_at',null).order('created_at',{ascending:false}).limit(120);
  const resources=(resourcesR.data||[]).filter((r:any)=>{const c=courseOf(r);return !!c?.published&&!c?.archived_at});
  if(!resources.length)return {recommended:[],popular:[],newInFollowed:[]};

  const resourceIds=resources.map((r:any)=>r.id);
  const [followsR,favsR,ownRatingsR,activityR,allRatingsR,allFavsR]=await Promise.all([
    sb.from('student_course_follows').select('course_id').eq('student_id',studentId).limit(200),
    sb.from('student_favorites').select('resource_id').eq('student_id',studentId).limit(1000),
    sb.from('resource_ratings').select('resource_id,rating').eq('student_id',studentId).limit(1000),
    sb.from('student_activity_logs').select('resource_id,action,created_at').eq('student_id',studentId).not('resource_id','is',null).order('created_at',{ascending:false}).limit(120),
    sb.from('resource_ratings').select('resource_id,rating').in('resource_id',resourceIds).limit(3000),
    sb.from('student_favorites').select('resource_id').in('resource_id',resourceIds).limit(3000)
  ]);

  const stats=new Map<string,Stats>();
  for(const x of allRatingsR.data||[]){const s=stats.get(x.resource_id)||{sum:0,count:0,favorites:0};s.sum+=Number(x.rating||0);s.count++;stats.set(x.resource_id,s)}
  for(const x of allFavsR.data||[]){const s=stats.get(x.resource_id)||{sum:0,count:0,favorites:0};s.favorites++;stats.set(x.resource_id,s)}

  const byId=new Map(resources.map((r:any)=>[r.id,r]));
  const followed=new Set<string>(((followsR.data||[]) as any[]).map((x:any)=>String(x.course_id)));
  const eligibleCourses=new Set<string>();
  try{
    const {data:enrollment}=await sb.from('student_curriculum_enrollments').select('version_id').eq('student_id',studentId).maybeSingle();
    if(enrollment?.version_id){
      const [cc,rel,st]=await Promise.all([sb.from('curriculum_courses').select('id,code,name,credits,category,requirement_text,rules_verified,cbc_course_id').eq('version_id',enrollment.version_id),sb.from('course_relationships').select('course_id,required_course_id,relation,requirement_group,allow_concurrent'),sb.from('student_course_state').select('curriculum_course_id,status').eq('student_id',studentId)]);
      const courseRows:any[]=cc.data||[],ids=new Set(courseRows.map(c=>c.id));
      const states=new Map<string,StudyStatus>((st.data||[]).map((x:any)=>[x.curriculum_course_id,x.status]));
      for(const c of courseRows){const s=eligibility(c,(rel.data||[]).filter((r:any)=>ids.has(r.course_id)),states);if(c.cbc_course_id&&['academically_eligible','eligible_with_review'].includes(s))eligibleCourses.add(c.cbc_course_id)}
    }
  }catch{} // A curriculum not yet migrated must never interrupt the existing V1 recommendations.
  const interacted=new Set<string>();
  const courseWeight=new Map<string,number>();
  const typeWeight=new Map<string,number>();
  const chapterWeight=new Map<string,number>();

  for(const courseId of followed)courseWeight.set(courseId,(courseWeight.get(courseId)||0)+5);
  for(const f of favsR.data||[]){
    interacted.add(f.resource_id);
    const r:any=byId.get(f.resource_id);if(!r)continue;
    courseWeight.set(r.course_id,(courseWeight.get(r.course_id)||0)+4);
    typeWeight.set(r.type,(typeWeight.get(r.type)||0)+3);
    chapterWeight.set(chapterKey(r.course_id,r.chapter),(chapterWeight.get(chapterKey(r.course_id,r.chapter))||0)+4);
  }
  for(const x of ownRatingsR.data||[]){
    interacted.add(x.resource_id);
    const r:any=byId.get(x.resource_id);if(!r)continue;
    const w=Math.max(1,Number(x.rating||0)-2);
    courseWeight.set(r.course_id,(courseWeight.get(r.course_id)||0)+w);
    typeWeight.set(r.type,(typeWeight.get(r.type)||0)+w);
    chapterWeight.set(chapterKey(r.course_id,r.chapter),(chapterWeight.get(chapterKey(r.course_id,r.chapter))||0)+w);
  }
  const actionWeight:Record<string,number>={download:4,view:1,favorite:5,rating:3};
  for(const x of activityR.data||[]){
    if(!x.resource_id)continue;interacted.add(x.resource_id);
    const r:any=byId.get(x.resource_id);if(!r)continue;
    const w=actionWeight[x.action]||1;
    courseWeight.set(r.course_id,(courseWeight.get(r.course_id)||0)+w);
    typeWeight.set(r.type,(typeWeight.get(r.type)||0)+Math.min(3,w));
    chapterWeight.set(chapterKey(r.course_id,r.chapter),(chapterWeight.get(chapterKey(r.course_id,r.chapter))||0)+w);
  }

  const scored=resources.map((r:any)=>{
    const st=stats.get(r.id)||{sum:0,count:0,favorites:0};
    const followedBoost=followed.has(r.course_id)?34:0;
    const cw=Math.min(24,(courseWeight.get(r.course_id)||0)*2.4);
    const tw=Math.min(15,(typeWeight.get(r.type)||0)*2);
    const chw=Math.min(24,(chapterWeight.get(chapterKey(r.course_id,r.chapter))||0)*2.4);
    const score=globalScore(r,st)+followedBoost+cw+tw+chw+(eligibleCourses.has(r.course_id)?12:0)-(interacted.has(r.id)?45:0);
    let reason='شائع ومفيد داخل المكتبة';
    if(followed.has(r.course_id))reason=`لأنك تتابع مادة ${courseOf(r)?.name||''}`;
    else if(eligibleCourses.has(r.course_id))reason='لأن المادة أصبحت مؤهلة أكاديميًا بحسب حالتك المسجلة';
    else if(chw>=8)reason='مرتبط بفصل سبق أن تفاعلت معه';
    else if(cw>=8)reason='مرتبط بموادك ونشاطك السابق';
    else if(tw>=6)reason='من نوع محتوى تستخدمه كثيرًا';
    else if(st.count&&st.sum/st.count>=4.2)reason='تقييمه مرتفع بين الطلاب';
    else if(dayAge(r.created_at)<=14)reason='محتوى جديد في المكتبة';
    return enrich(r,stats,reason,score);
  }).sort((a:any,b:any)=>b.recommendation_score-a.recommendation_score);

  let recommended=scored.filter((r:any)=>!interacted.has(r.id)).slice(0,6);
  if(!recommended.length)recommended=scored.slice(0,6);

  const preferredCourses=new Set<string>([...followed,...courseWeight.keys()]);
  const popularPool=(preferredCourses.size?resources.filter((r:any)=>preferredCourses.has(r.course_id)):resources)
    .map((r:any)=>{
      const st=stats.get(r.id)||{sum:0,count:0,favorites:0};
      return enrich(r,stats,preferredCourses.size?'الأكثر رواجًا ضمن موادك':'الأكثر رواجًا في المكتبة',globalScore(r,st));
    }).sort((a:any,b:any)=>b.recommendation_score-a.recommendation_score);
  const popular=popularPool.slice(0,4);

  const newInFollowed=(followed.size?resources.filter((r:any)=>followed.has(r.course_id)):[])
    .sort((a:any,b:any)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime())
    .slice(0,4)
    .map((r:any)=>enrich(r,stats,`جديد في ${courseOf(r)?.name||'مادة تتابعها'}`,Math.max(0,30-dayAge(r.created_at))));

  return {recommended,popular,newInFollowed};
}

export async function similarResources(resourceId:string,limit=4){
  const sb=dbAdmin();
  const {data:current}=await sb.from('resources')
    .select('id,course_id,chapter,type').eq('id',resourceId).eq('published',true).is('archived_at',null).maybeSingle();
  if(!current)return [];
  const {data:rows}=await sb.from('resources')
    .select('id,course_id,chapter,type,original_filename,contributor_name,created_at,download_count,courses(name,slug,published,archived_at)')
    .eq('course_id',current.course_id).eq('published',true).is('archived_at',null).neq('id',resourceId).limit(120);
  const candidates=(rows||[]).filter((r:any)=>{const c=courseOf(r);return !!c?.published&&!c?.archived_at});
  if(!candidates.length)return [];
  const ids=candidates.map((x:any)=>x.id);
  const [ratingsR,favsR]=await Promise.all([
    sb.from('resource_ratings').select('resource_id,rating').in('resource_id',ids),
    sb.from('student_favorites').select('resource_id').in('resource_id',ids)
  ]);
  const stats=new Map<string,Stats>();
  for(const x of ratingsR.data||[]){const s=stats.get(x.resource_id)||{sum:0,count:0,favorites:0};s.sum+=Number(x.rating||0);s.count++;stats.set(x.resource_id,s)}
  for(const x of favsR.data||[]){const s=stats.get(x.resource_id)||{sum:0,count:0,favorites:0};s.favorites++;stats.set(x.resource_id,s)}
  const complement=new Set(COMPLEMENTS[current.type]||[]);
  return candidates.map((r:any)=>{
    const sameChapter=String(r.chapter||'').trim()&&String(r.chapter||'').trim().toLowerCase()===String(current.chapter||'').trim().toLowerCase();
    const relatedType=complement.has(r.type);
    const st=stats.get(r.id)||{sum:0,count:0,favorites:0};
    const score=(sameChapter?55:0)+(relatedType?32:0)+(r.type===current.type?12:0)+globalScore(r,st);
    const reason=sameChapter&&relatedType?'نفس الفصل ونوع مكمل':sameChapter?'من نفس الفصل':relatedType?'نوع مكمل لهذا الملف':'من نفس المادة';
    return enrich(r,stats,reason,score);
  }).sort((a:any,b:any)=>b.recommendation_score-a.recommendation_score).slice(0,limit);
}
