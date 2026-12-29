import {supabaseAdmin} from './supabase';
import {RESOURCE_TYPES,RESOURCE_TYPE_LABELS} from './constants';

export type SearchFilters={course?:string;type?:string;creator?:string;topic?:string;year?:string};
export type SmartSuggestion={result_type:'course'|'topic'|'material'|'creator';result_id:string;label:string;secondary:string;score:number};

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function normalizeSearchQuery(q:string){
 return String(q||'').normalize('NFC').replace(/[^\p{L}\p{N}\s-]/gu,' ').replace(/\s+/g,' ').trim().slice(0,120);
}
function courseOf(row:any){return Array.isArray(row.courses)?row.courses[0]:row.courses}

export async function getSearchSuggestions(query:string,limit=8,client?:ReturnType<typeof supabaseAdmin>):Promise<SmartSuggestion[]>{
 const q=normalizeSearchQuery(query);
 if(q.length<2)return [];
 const sb=client||supabaseAdmin();
 const {data,error}=await sb.rpc('cbc_search_suggestions',{p_query:q,p_limit:Math.min(Math.max(limit,1),20)});
 if(error){
  console.error('CBC smart suggestions failed',{code:error.code,message:error.message});
  return [];
 }
 return (data||[]).map((x:any)=>({
  result_type:x.result_type,
  result_id:x.result_id,
  label:String(x.label||''),
  secondary:String(x.secondary||''),
  score:Number(x.score||0)
 })).filter((x:any)=>uuid.test(x.result_id)&&['course','topic','material','creator'].includes(x.result_type));
}

// The UI consumes this adapter's result shape. Search stays PostgreSQL-backed and
// augments exact ILIKE matching with pg_trgm suggestions for small typing mistakes.
export async function searchCBC(query:string,filters:SearchFilters={},client?:ReturnType<typeof supabaseAdmin>){
 const q=normalizeSearchQuery(query);
 const term=`%${q}%`,type=RESOURCE_TYPES.includes(filters.type as any)?filters.type:'',course=uuid.test(filters.course||'')?filters.course:'',creator=uuid.test(filters.creator||'')?filters.creator:'',topic=normalizeSearchQuery(filters.topic||''),year=/^20\d\d$/.test(filters.year||'')?filters.year:'';
 if(!q&&!type&&!course&&!creator&&!topic&&!year)return {courses:[],topics:[],materials:[],creators:[],fuzzy:false};

 const sb=client||supabaseAdmin();
 let coursesQuery=sb.from('courses').select('id,name,slug,short_description,icon_key,published,archived_at').eq('published',true).is('archived_at',null).limit(30);
 let topicsQuery=sb.from('course_topics').select('id,name,course_id,courses!inner(name,slug,published,archived_at)').eq('active',true).limit(30);
 let materialsQuery=sb.from('resources').select('id,course_id,type,chapter,original_filename,contributor_name,contributor_member_id,created_at,courses!inner(name,slug,published,archived_at)').eq('published',true).is('archived_at',null).eq('courses.published',true).is('courses.archived_at',null).order('created_at',{ascending:false}).limit(75);
 if(q){
  coursesQuery=coursesQuery.or(`name.ilike.${term},short_description.ilike.${term}`);
  topicsQuery=topicsQuery.ilike('name',term);
  materialsQuery=materialsQuery.or(`original_filename.ilike.${term},chapter.ilike.${term},contributor_name.ilike.${term},type.ilike.${term}`);
 }
 if(course){coursesQuery=coursesQuery.eq('id',course);topicsQuery=topicsQuery.eq('course_id',course);materialsQuery=materialsQuery.eq('course_id',course)}
 if(type)materialsQuery=materialsQuery.eq('type',type);
 if(creator)materialsQuery=materialsQuery.eq('contributor_member_id',creator);
 if(topic)materialsQuery=materialsQuery.ilike('chapter',`%${topic}%`);
 if(year)materialsQuery=materialsQuery.ilike('original_filename',`%${year}%`);

 const [cr,tr,mr,codeR,suggestions]=await Promise.all([
  coursesQuery,
  topicsQuery,
  materialsQuery,
  q?sb.from('curriculum_courses').select('cbc_course_id').eq('code',q).limit(10):Promise.resolve({data:[],error:null}),
  q?getSearchSuggestions(q,20,sb):Promise.resolve([])
 ]);
 if(cr.error||tr.error||mr.error)throw new Error('Search data unavailable');

 const codeIds=(codeR.data||[]).map((x:any)=>x.cbc_course_id).filter(Boolean);
 const fuzzyCourseIds=suggestions.filter(x=>x.result_type==='course').map(x=>x.result_id);
 const fuzzyTopicIds=suggestions.filter(x=>x.result_type==='topic').map(x=>x.result_id);
 const fuzzyMaterialIds=suggestions.filter(x=>x.result_type==='material').map(x=>x.result_id);
 const fuzzyCreatorIds=suggestions.filter(x=>x.result_type==='creator').map(x=>x.result_id);

 const [codeCourses,fuzzyCourses,fuzzyTopics,fuzzyMaterials,creatorMaterials]=await Promise.all([
  codeIds.length?sb.from('courses').select('id,name,slug,short_description,icon_key,published,archived_at').in('id',codeIds).eq('published',true).is('archived_at',null):Promise.resolve({data:[]}),
  fuzzyCourseIds.length?sb.from('courses').select('id,name,slug,short_description,icon_key,published,archived_at').in('id',fuzzyCourseIds).eq('published',true).is('archived_at',null):Promise.resolve({data:[]}),
  fuzzyTopicIds.length?sb.from('course_topics').select('id,name,course_id,courses!inner(name,slug,published,archived_at)').in('id',fuzzyTopicIds).eq('active',true).eq('courses.published',true).is('courses.archived_at',null):Promise.resolve({data:[]}),
  fuzzyMaterialIds.length?sb.from('resources').select('id,course_id,type,chapter,original_filename,contributor_name,contributor_member_id,created_at,courses!inner(name,slug,published,archived_at)').in('id',fuzzyMaterialIds).eq('published',true).is('archived_at',null).eq('courses.published',true).is('courses.archived_at',null):Promise.resolve({data:[]}),
  fuzzyCreatorIds.length?sb.from('resources').select('id,course_id,type,chapter,original_filename,contributor_name,contributor_member_id,created_at,courses!inner(name,slug,published,archived_at)').in('contributor_member_id',fuzzyCreatorIds).eq('published',true).is('archived_at',null).eq('courses.published',true).is('courses.archived_at',null).order('created_at',{ascending:false}).limit(75):Promise.resolve({data:[]})
 ]);

 const courses=Array.from(new Map([
  ...(cr.data||[]),...(codeCourses.data||[]),...(fuzzyCourses.data||[])
 ].map((x:any)=>[x.id,x])).values());

 const topics=Array.from(new Map([
  ...(tr.data||[]),...(fuzzyTopics.data||[])
 ].map((x:any)=>[x.id,x])).values()).filter((x:any)=>courseOf(x)?.published&&!courseOf(x)?.archived_at);

 let courseMaterials:any[]=[];
 const matchedIds=courses.map((x:any)=>x.id).filter((id:string)=>!course||id===course);
 if(q&&matchedIds.length){
  let byCourse=sb.from('resources').select('id,course_id,type,chapter,original_filename,contributor_name,contributor_member_id,created_at,courses!inner(name,slug,published,archived_at)').in('course_id',matchedIds).eq('published',true).is('archived_at',null).eq('courses.published',true).is('courses.archived_at',null).order('created_at',{ascending:false}).limit(75);
  if(type)byCourse=byCourse.eq('type',type);
  if(creator)byCourse=byCourse.eq('contributor_member_id',creator);
  if(topic)byCourse=byCourse.ilike('chapter',`%${topic}%`);
  if(year)byCourse=byCourse.ilike('original_filename',`%${year}%`);
  const extra=await byCourse;
  if(extra.error)throw new Error('Search data unavailable');
  courseMaterials=extra.data||[];
 }

 const materials=Array.from(new Map([
  ...(mr.data||[]),...(fuzzyMaterials.data||[]),...(creatorMaterials.data||[]),...courseMaterials
 ].map((r:any)=>[r.id,r])).values())
  .filter((x:any)=>courseOf(x)?.published&&!courseOf(x)?.archived_at)
  .filter((r:any)=>!course||r.course_id===course)
  .filter((r:any)=>!type||r.type===type)
  .map((r:any)=>({...r,type_label:RESOURCE_TYPE_LABELS[r.type]||r.type}));

 const creatorMap=new Map<string,{id:string;name:string;count:number}>();
 for(const r of materials)if(r.contributor_member_id){
  const x=creatorMap.get(r.contributor_member_id)||{id:r.contributor_member_id,name:r.contributor_name||'مساهم',count:0};
  x.count++;creatorMap.set(x.id,x);
 }
 return {courses,topics,materials,creators:[...creatorMap.values()],fuzzy:suggestions.length>0};
}
