import {redirect} from 'next/navigation';
import ForcePasswordChange from '../../components/ForcePasswordChange';
import AdminDashboard from '../../components/AdminDashboardClient';
import {clientAdminAccount} from '../../lib/client-account';
import {currentAdmin,can} from '../../lib/auth';
import {supabaseAdmin} from '../../lib/supabase';
import {getSiteSettings} from '../../lib/site';
import {getPresenceSnapshot} from '../../lib/presence';
import {teamNavigation} from '../../lib/team-navigation';

export const dynamic='force-dynamic';

export default async function AdminPage({searchParams}:{searchParams:Promise<{tab?:string}>}){
 const a=await currentAdmin();
 if(!a)redirect('/team');
 if(a.admin_users.must_change_password)return <ForcePasswordChange displayName={a.admin_users.display_name} username={a.admin_users.username}/>;

 const requested=(await searchParams).tab||'dashboard';
 const allowedTabs=teamNavigation(a.admin_users.role).filter(item=>item.href.startsWith('/admin?tab=')).map(item=>item.key);
 const tab=allowedTabs.includes(requested)?requested:'dashboard';
 const sb=supabaseAdmin();

 let courses:any[]=[],topics:any[]=[],resources:any[]=[],videos:any[]=[],members:any[]=[];
 let activityLogs:any[]=[],studentLogs:any[]=[],students:any[]=[],comments:any[]=[],training:any[]=[],stats:any[]=[],curriculumCourses:any[]=[];
 let settings:any={};
 let presenceStats:any={onlineStudents:0,uniqueStudents:0,registeredStudents:0,onlineMembers:0,totalMembers:0,onlineStudentList:[],onlineMemberList:[],recentStudents:[]};

 const loadCourses=async()=>{
  const r=await sb.from('courses').select('*').order('sort_order').order('name');
  return r.data||[];
 };
 const loadTopics=async()=>{
  const r=await sb.from('course_topics').select('*').order('sort_order').order('name');
  return r.data||[];
 };
 const loadMembers=async()=>{
  const r=await sb.from('admin_users').select('id,username,display_name,member_code,university_id,role,active,archived_at,must_change_password,password_changed_at,temporary_password_issued_at,created_at').order('created_at',{ascending:false});
  return r.data||[];
 };
 const loadResources=async(limit=750)=>{
  const r=await sb.from('resources').select('id,course_id,chapter,type,original_filename,contributor_name,contributor_member_id,uploaded_by_member_id,file_size_bytes,download_count,created_at,updated_at,published,archived_at,storage_key,courses(name)').order('created_at',{ascending:false}).limit(limit);
  return r.data||[];
 };
 const loadVideos=async(limit=500)=>{
  const r=await sb.from('videos').select('id,course_id,topic,title,youtube_url,contributor_name,contributor_member_id,created_at,updated_at,published,archived_at,courses(name)').order('created_at',{ascending:false}).limit(limit);
  return r.data||[];
 };

 switch(tab){
  case 'dashboard':{
   const [rr,vv]=await Promise.all([
    sb.from('resources').select('id,course_id,chapter,type,original_filename,contributor_name,uploaded_by_member_id,download_count,created_at,published,archived_at,courses(name)').eq('uploaded_by_member_id',a.admin_users.id).order('created_at',{ascending:false}).limit(200),
    sb.from('videos').select('id,title,contributor_member_id,created_at,archived_at').eq('contributor_member_id',a.admin_users.id).order('created_at',{ascending:false}).limit(100)
   ]);
   resources=rr.data||[];videos=vv.data||[];
   if(a.admin_users.role==='primary_admin'){
    try{presenceStats=await getPresenceSnapshot()}catch{}
   }
   break;
  }
  case 'mine':{
   const r=await sb.from('resources').select('id,course_id,chapter,type,original_filename,contributor_name,uploaded_by_member_id,download_count,created_at,published,archived_at,courses(name)').eq('uploaded_by_member_id',a.admin_users.id).order('created_at',{ascending:false}).limit(500);
   resources=r.data||[];
   break;
  }
  case 'upload':
  case 'multi-upload':{
   [courses,topics,members]=await Promise.all([loadCourses(),loadTopics(),loadMembers()]);
   break;
  }
  case 'content':{
   [courses,resources,members]=await Promise.all([loadCourses(),loadResources(750),loadMembers()]);
   break;
  }
  case 'courses':{
   const [cc,cr]=await Promise.all([
    loadCourses(),
    sb.from('curriculum_courses').select('id,code,name,credits,category,cbc_course_id,version_id,curriculum_versions!inner(active,title,code)').eq('curriculum_versions.active',true).order('code')
   ]);
   courses=cc;curriculumCourses=cr.data||[];
   if(cr.error)console.error('CBC curriculum admin catalog failed',{code:cr.error.code,message:cr.error.message});
   break;
  }
  case 'topics':{
   [courses,topics]=await Promise.all([loadCourses(),loadTopics()]);
   break;
  }
  case 'videos':{
   [courses,videos,members]=await Promise.all([loadCourses(),loadVideos(),loadMembers()]);
   break;
  }
  case 'members':{
   members=await loadMembers();
   break;
  }
  case 'stats':{
   const [mm,rr,vv]=await Promise.all([
    loadMembers(),
    sb.from('resources').select('contributor_member_id,type,created_at').not('contributor_member_id','is',null).is('archived_at',null).limit(2000),
    sb.from('videos').select('contributor_member_id,created_at').not('contributor_member_id','is',null).is('archived_at',null).limit(1500)
   ]);
   members=mm;
   const now=Date.now(),month=30*24*60*60*1000;
   const aggregate=new Map<string,{total_resources:number;total_videos:number;this_month:number;last_ts:number;last_contribution:string|null;by_type:Record<string,number>}>();
   const get=(id:string)=>{
    let row=aggregate.get(id);
    if(!row){row={total_resources:0,total_videos:0,this_month:0,last_ts:0,last_contribution:null,by_type:{}};aggregate.set(id,row)}
    return row;
   };
   for(const r of rr.data||[]){
    const id=String(r.contributor_member_id||'');if(!id)continue;
    const row=get(id),ts=Date.parse(r.created_at||'');
    row.total_resources++;
    row.by_type[r.type]=(row.by_type[r.type]||0)+1;
    if(Number.isFinite(ts)){
     if(now-ts<=month)row.this_month++;
     if(ts>row.last_ts){row.last_ts=ts;row.last_contribution=r.created_at}
    }
   }
   for(const v of vv.data||[]){
    const id=String(v.contributor_member_id||'');if(!id)continue;
    const row=get(id),ts=Date.parse(v.created_at||'');
    row.total_videos++;
    if(Number.isFinite(ts)){
     if(now-ts<=month)row.this_month++;
     if(ts>row.last_ts){row.last_ts=ts;row.last_contribution=v.created_at}
    }
   }
   stats=members.filter((m:any)=>m.role!=='primary_admin').map((m:any)=>{
    const row=aggregate.get(m.id)||{total_resources:0,total_videos:0,this_month:0,last_contribution:null,by_type:{}};
    return {...m,...row,total:row.total_resources+row.total_videos};
   });
   break;
  }
  case 'students':{
   if(can(a,'manage_students')){
    const st=await sb.from('students').select('*').order('last_login_at',{ascending:false}).limit(250);
    const base=st.data||[];
    const ids=base.map((x:any)=>x.id);
    if(ids.length){
     const [dl,rt,cm]=await Promise.all([
      sb.from('student_activity_logs').select('student_id').eq('action','download').in('student_id',ids).limit(5000),
      sb.from('resource_ratings').select('student_id').in('student_id',ids).limit(5000),
      sb.from('resource_comments').select('student_id').in('student_id',ids).is('deleted_at',null).limit(5000)
     ]);
     const counts=(rows:any[])=>{const map=new Map<string,number>();for(const row of rows||[])map.set(row.student_id,(map.get(row.student_id)||0)+1);return map};
     const downloads=counts(dl.data||[]),ratings=counts(rt.data||[]),commentCounts=counts(cm.data||[]);
     students=base.map((x:any)=>({...x,downloads:downloads.get(x.id)||0,ratings:ratings.get(x.id)||0,comments:commentCounts.get(x.id)||0}));
    }else students=[];
   }
   break;
  }
  case 'comments':{
   if(can(a,'moderate_comments')){
    const r=await sb.from('resource_comments').select('*,students(name,email),resources(original_filename)').is('deleted_at',null).order('created_at',{ascending:false}).limit(200);
    comments=r.data||[];
   }
   break;
  }
  case 'teamlog':{
   if(can(a,'view_team_activity')){
    const r=await sb.from('activity_logs').select('*').order('created_at',{ascending:false}).limit(200);
    activityLogs=r.data||[];
   }
   break;
  }
  case 'studentlog':{
   if(can(a,'view_student_activity')){
    const r=await sb.from('student_activity_logs').select('*,students(name,email),resources(original_filename)').order('created_at',{ascending:false}).limit(250);
    studentLogs=r.data||[];
   }
   break;
  }
  case 'training':{
   const r=await sb.from('training_courses').select('*').order('sort_order').order('created_at',{ascending:false}).limit(300);
   training=r.data||[];
   break;
  }
  case 'archive':{
   const [cc,tt,rr,vv,mm,tr]=await Promise.all([
    sb.from('courses').select('*').not('archived_at','is',null).order('name').limit(300),
    sb.from('course_topics').select('*').eq('active',false).order('name').limit(500),
    sb.from('resources').select('id,course_id,chapter,type,original_filename,contributor_name,contributor_member_id,uploaded_by_member_id,created_at,published,archived_at,storage_key').not('archived_at','is',null).order('created_at',{ascending:false}).limit(1000),
    sb.from('videos').select('id,course_id,title,contributor_name,contributor_member_id,created_at,published,archived_at').not('archived_at','is',null).order('created_at',{ascending:false}).limit(750),
    sb.from('admin_users').select('id,username,display_name,member_code,university_id,role,active,archived_at,must_change_password,password_changed_at,temporary_password_issued_at,created_at').not('archived_at','is',null).order('created_at',{ascending:false}).limit(300),
    sb.from('training_courses').select('*').not('archived_at','is',null).order('sort_order').order('created_at',{ascending:false}).limit(500)
   ]);
   courses=cc.data||[];topics=tt.data||[];resources=rr.data||[];videos=vv.data||[];members=mm.data||[];training=tr.data||[];
   break;
  }
  case 'settings':{
   settings=await getSiteSettings();
   break;
  }
 }

 return <AdminDashboard
  key={tab}
  admin={clientAdminAccount(a.admin_users)}
  courses={courses}
  topics={topics}
  resources={resources}
  videos={videos}
  users={members}
  siteSettings={settings}
  activityLogs={activityLogs}
  studentLogs={studentLogs}
  students={students}
  comments={comments}
  training={training}
  stats={stats}
  presenceStats={presenceStats}
  curriculumCourses={curriculumCourses}
 />;
}
