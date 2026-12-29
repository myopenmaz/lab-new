'use client';

import PrimaryAdminPasswordPanel from './PrimaryAdminPasswordPanel';

import {useEffect,useMemo,useState} from 'react';
import {useRouter,useSearchParams} from 'next/navigation';
import Icon from './Icon';
import PdfUploader from './PdfUploader';
import MultiPdfUploader from './MultiPdfUploader';
import TeamWorkspaceShell from './TeamWorkspaceShell';
import MemberHome from './MemberHome';
import TeamMaterialRow from './TeamMaterialRow';
import {teamNavigation} from '../lib/team-navigation';
import {ROLE_LABELS,ROLE_PERMISSIONS} from '../lib/roles';
import {RESOURCE_TYPE_LABELS} from '../lib/constants';
import {requestDeleteCode} from '../lib/delete-confirmation';

function has(admin:any,key:string){
  return admin?.role==='primary_admin'||!!ROLE_PERMISSIONS[String(admin?.role||'member')]?.[key];
}
async function api(url:string,options:any={}){
  const r=await fetch(url,options);
  const j=await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(j.error||`Request failed (${r.status})`);
  return j;
}
function statusLabel(status:string){
  return status==='active'?'التسجيل متاح':status==='coming_soon'?'قريبًا':'مغلق';
}



export default function AdminDashboard(props:any){
  const {admin,siteSettings,activityLogs,studentLogs,stats}=props;
  const curriculumCourses=props.curriculumCourses||[];
  const searchParams=useSearchParams();
  const router=useRouter();
  const [livePresence,setLivePresence]=useState<any>(props.presenceStats||{});
  const allowedTabs=teamNavigation(admin.role).filter(item=>item.href.startsWith('/admin?tab=')).map(item=>item.key);
  const requestedTab=searchParams.get('tab')||'dashboard';
  const [tab,setTab]=useState(()=>allowedTabs.includes(requestedTab)?requestedTab:'dashboard');
  const [msg,setMsg]=useState('');
  const [busy,setBusy]=useState(false);
  const [credential,setCredential]=useState<any>(null);
  useEffect(()=>{setTab(allowedTabs.includes(requestedTab)?requestedTab:'dashboard')},[requestedTab,admin.role]);

  const [courses,setCourses]=useState(props.courses||[]);
  const [topics,setTopics]=useState(props.topics||[]);
  const [resources,setResources]=useState(props.resources||[]);
  const [videos,setVideos]=useState(props.videos||[]);
  const [members,setMembers]=useState(props.users||[]);
  const [students,setStudents]=useState(props.students||[]);
  const [comments,setComments]=useState(props.comments||[]);
  const [training,setTraining]=useState(props.training||[]);
  const [settings,setSettings]=useState(siteSettings||{});
  const [selected,setSelected]=useState<string[]>([]);
  const [q,setQ]=useState('');
  const [curriculumChoice,setCurriculumChoice]=useState('');
  const selectedCurriculum=curriculumCourses.find((x:any)=>`${x.code} — ${x.name}`===curriculumChoice)||null;
  const availableCurriculum=curriculumCourses.filter((x:any)=>!x.cbc_course_id||courses.some((c:any)=>c.id===x.cbc_course_id&&c.archived_at));

  useEffect(()=>{
    if(admin?.role!=='primary_admin')return;
    let stopped=false;
    const refresh=async()=>{
      try{
        const r=await fetch('/api/admin/presence',{cache:'no-store'});
        if(!r.ok)return;
        const j=await r.json();
        if(!stopped)setLivePresence(j);
      }catch{}
    };
    refresh();
    const timer=window.setInterval(refresh,30000);
    return()=>{stopped=true;window.clearInterval(timer)};
  },[admin?.role]);

  const relativePresenceTime=(iso?:string)=>{
    if(!iso)return '—';
    const seconds=Math.max(0,Math.floor((Date.now()-new Date(iso).getTime())/1000));
    if(seconds<60)return 'الآن';
    const minutes=Math.floor(seconds/60);
    if(minutes<60)return `منذ ${minutes} ${minutes===1?'دقيقة':'دقائق'}`;
    const hours=Math.floor(minutes/60);
    if(hours<24)return `منذ ${hours} ${hours===1?'ساعة':'ساعات'}`;
    return new Date(iso).toLocaleString('ar-JO');
  };

  const [editingResource,setEditingResource]=useState<any>(null);
  const [editingVideo,setEditingVideo]=useState<any>(null);
  const [editingTraining,setEditingTraining]=useState<any>(null);
  const [editingTopic,setEditingTopic]=useState<any>(null);

  useEffect(()=>{
    const requested=searchParams.get('resource');
    if(!requested||editingResource||!has(admin,'edit_resources'))return;
    const match=resources.find((r:any)=>r.id===requested&&!r.archived_at);
    if(match){setTab('content');setEditingResource(match)}
  },[searchParams,resources,editingResource,admin]);

  const visibleResources=useMemo(()=>resources.filter((r:any)=>!r.archived_at&&(!q||`${r.original_filename} ${r.chapter} ${r.contributor_name} ${r.courses?.name||''}`.toLowerCase().includes(q.toLowerCase()))),[resources,q]);
  const activeMembers=members.filter((m:any)=>m.role!=='primary_admin'&&!m.archived_at);
  const activeCourses=courses.filter((c:any)=>!c.archived_at);
  const activeVideos=videos.filter((v:any)=>!v.archived_at);
  const activeTraining=training.filter((t:any)=>!t.archived_at);
  const activeTopics=topics.filter((t:any)=>t.active!==false);

  function notice(text:string){
    setMsg(text);
    window.setTimeout(()=>setMsg(''),4500);
  }
  function selectTab(id:string){if(!allowedTabs.includes(id)||id===tab)return;router.push(`/admin?tab=${encodeURIComponent(id)}`);}
  async function log(action:string,entity_type?:string,entity_id?:string,label?:string){
    try{await fetch('/api/admin/activity',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,entity_type,entity_id,entity_label:label})})}catch{}
  }

  async function sendCourseUpdate(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();const form=e.currentTarget,fd=new FormData(form);
    try{const j=await api('/api/admin/notifications',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(fd.entries()))});form.reset();notice(`تم إرسال الإشعار إلى ${j.count} طالب متابع ✓`)}catch(e:any){notice(e.message)}
  }

  async function createMember(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();const form=e.currentTarget,fd=new FormData(form);setBusy(true);
    try{
      const j=await api('/api/admin/users',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(fd.entries()))});
      setMembers((x:any[])=>[j.user,...x]);setCredential(j);form.reset();notice('تم إنشاء الحساب وبيانات الدخول ✓');await log('member_created','member',j.user.id,j.user.display_name);
    }catch(e:any){notice(e.message)}finally{setBusy(false)}
  }
  async function updateMemberRole(m:any,role:string){
    try{const j=await api('/api/admin/users',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:m.id,role})});setMembers((x:any[])=>x.map(y=>y.id===m.id?j.user:y));notice('تم تحديث الدور ✓');await log('member_role_changed','member',m.id,m.display_name)}catch(e:any){notice(e.message)}
  }
  async function resetPassword(m:any){
    if(!confirm(`إنشاء كلمة مرور مؤقتة جديدة لـ ${m.display_name||m.username}؟ سيتم تسجيل الخروجه من كل الجلسات.`))return;
    try{const j=await api('/api/admin/users',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:m.id,action:'reset_password'})});setCredential(j);setMembers((x:any[])=>x.map(y=>y.id===m.id?j.user:y));notice('تم إنشاء بيانات دخول مؤقتة جديدة ✓');await log('member_password_reset','member',m.id,m.display_name)}catch(e:any){notice(e.message)}
  }
  async function toggleMember(m:any){
    const next=!m.active;
    if(!next&&!confirm(`تعطيل حساب ${m.display_name||m.username}؟ سيبقى العضو محفوظًا لكن لن يستطيع تسجيل الدخول.`))return;
    try{const j=await api('/api/admin/users',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:m.id,active:next})});setMembers((x:any[])=>x.map(y=>y.id===m.id?j.user:y));notice(next?'تم تفعيل حساب العضو ✓':'تم تعطيل حساب العضو ✓');await log(next?'member_enabled':'member_disabled','member',m.id,m.display_name)}catch(e:any){notice(e.message)}
  }
  async function deleteMember(m:any){
    const code=requestDeleteCode('العضو «'+(m.display_name||m.username)+'»');if(!code)return;
    try{await api('/api/admin/users',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:m.id,confirm:code})});setMembers((x:any[])=>x.filter(y=>y.id!==m.id));notice('تم حذف العضو ✓');await log('member_deleted','member',m.id,m.display_name)}catch(e:any){notice(e.message)}
  }
  async function restoreMember(m:any){
    try{const j=await api('/api/admin/users',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:m.id,action:'restore'})});setMembers((x:any[])=>x.map(y=>y.id===m.id?j.user:y));notice('تمت استعادة العضو ✓');await log('member_restored','member',m.id,m.display_name)}catch(e:any){notice(e.message)}
  }

  async function createCourse(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();
    const form=e.currentTarget,fd=new FormData(form),payload:any=Object.fromEntries(fd.entries());
    if(selectedCurriculum){
      payload.curriculum_course_id=selectedCurriculum.id;
      payload.name=selectedCurriculum.name;
      if(!String(payload.slug||'').trim())payload.slug=`course-${selectedCurriculum.code}`;
    }
    setBusy(true);
    try{
      const j=await api('/api/admin/courses',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      setCourses((x:any[])=>[...x,j.course]);
      form.reset();
      setCurriculumChoice('');
      notice(selectedCurriculum?`تمت إضافة وربط ${selectedCurriculum.code} ✓`:'تمت إضافة المادة ✓');
      await log('course_created','course',j.course.id,j.course.name);
    }catch(e:any){notice(e.message)}finally{setBusy(false)}
  }
  async function saveCourse(e:React.FormEvent<HTMLFormElement>,c:any){
    e.preventDefault();const fd=new FormData(e.currentTarget);
    try{const j=await api('/api/admin/courses',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:c.id,name:fd.get('name'),slug:fd.get('slug'),category:fd.get('category'),icon_key:fd.get('icon_key'),short_description:fd.get('short_description'),description:fd.get('description'),sort_order:Number(fd.get('sort_order')||0),published:fd.get('published')==='on'})});setCourses((x:any[])=>x.map(y=>y.id===c.id?j.course:y));notice('تم حفظ تعديلات المادة ✓');await log('course_updated','course',c.id,j.course.name)}catch(e:any){notice(e.message)}
  }
  async function deleteCourse(c:any){
    const code=requestDeleteCode('المادة «'+c.name+'» (يجب حذف ملفاتها أولًا)');if(!code)return;
    try{await api('/api/admin/courses',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:c.id,confirm:code})});setCourses((x:any[])=>x.filter(y=>y.id!==c.id));setVideos((x:any[])=>x.filter(y=>y.course_id!==c.id));setTopics((x:any[])=>x.filter(y=>y.course_id!==c.id));notice('تم حذف المادة ✓');await log('course_deleted','course',c.id,c.name)}catch(e:any){notice(e.message)}
  }
  async function restoreCourse(c:any){
    try{const j=await api('/api/admin/courses',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:c.id,action:'restore',published:true})});setCourses((x:any[])=>x.map(y=>y.id===c.id?j.course:y));notice('تمت استعادة المادة ✓');await log('course_restored','course',c.id,c.name)}catch(e:any){notice(e.message)}
  }

  async function addTopic(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();const form=e.currentTarget,fd=new FormData(form);
    try{const j=await api('/api/admin/topics',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(fd.entries()))});setTopics((x:any[])=>[...x,j.topic]);form.reset();notice('تمت إضافة الفصل ✓');await log('topic_created','topic',j.topic.id,j.topic.name)}catch(e:any){notice(e.message)}
  }
  async function saveTopic(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();if(!editingTopic)return;const fd=new FormData(e.currentTarget);
    try{const j=await api('/api/admin/topics',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:editingTopic.id,course_id:fd.get('course_id'),name:fd.get('name'),sort_order:Number(fd.get('sort_order')||0),active:true})});setTopics((x:any[])=>x.map(y=>y.id===editingTopic.id?j.topic:y));setEditingTopic(null);notice('تم تعديل الفصل ✓');await log('topic_updated','topic',j.topic.id,j.topic.name)}catch(e:any){notice(e.message)}
  }
  async function deleteTopic(t:any){
    const code=requestDeleteCode('الفصل «'+t.name+'»');if(!code)return;
    try{await api('/api/admin/topics',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:t.id,confirm:code})});setTopics((x:any[])=>x.filter(y=>y.id!==t.id));notice('تم حذف الفصل ✓');await log('topic_deleted','topic',t.id,t.name)}catch(e:any){notice(e.message)}
  }
  async function restoreTopic(t:any){
    try{const j=await api('/api/admin/topics',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:t.id,active:true})});setTopics((x:any[])=>x.map(y=>y.id===t.id?j.topic:y));notice('تمت استعادة الفصل ✓')}catch(e:any){notice(e.message)}
  }

  async function addVideo(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();const form=e.currentTarget,fd=new FormData(form);
    try{const j=await api('/api/videos',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(fd.entries()))});setVideos((x:any[])=>[j.video,...x]);form.reset();notice('تم نشر الفيديو ✓');await log('video_created','video',j.video.id,j.video.title)}catch(e:any){notice(e.message)}
  }
  async function saveVideo(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();if(!editingVideo)return;const fd=new FormData(e.currentTarget);
    try{const j=await api(`/api/admin/videos/${editingVideo.id}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({course_id:fd.get('course_id'),topic:fd.get('topic'),title:fd.get('title'),youtube_url:fd.get('youtube_url'),contributor_member_id:fd.get('contributor_member_id'),published:fd.get('published')==='on'})});setVideos((x:any[])=>x.map(y=>y.id===editingVideo.id?j.video:y));setEditingVideo(null);notice('تم تعديل الفيديو ✓');await log('video_updated','video',j.video.id,j.video.title)}catch(e:any){notice(e.message)}
  }
  async function deleteVideo(v:any){
    const code=requestDeleteCode('الفيديو «'+v.title+'»');if(!code)return;
    try{await api('/api/admin/videos/'+v.id,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:code})});setVideos((x:any[])=>x.filter(y=>y.id!==v.id));notice('تم حذف الفيديو ✓');await log('video_deleted','video',v.id,v.title)}catch(e:any){notice(e.message)}
  }
  async function restoreVideo(v:any){
    try{const j=await api(`/api/admin/videos/${v.id}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'restore',published:true})});setVideos((x:any[])=>x.map(y=>y.id===v.id?j.video:y));notice('تمت استعادة الفيديو ✓')}catch(e:any){notice(e.message)}
  }

  async function saveResource(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();if(!editingResource)return;const fd=new FormData(e.currentTarget);
    try{const j=await api(`/api/admin/resources/${editingResource.id}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({course_id:fd.get('course_id'),chapter:fd.get('chapter'),type:fd.get('type'),contributor_member_id:fd.get('contributor_member_id'),published:fd.get('published')==='on'})});setResources((x:any[])=>x.map(y=>y.id===editingResource.id?j.resource:y));setEditingResource(null);notice('تم تعديل بيانات الملف ✓');await log('resource_updated','resource',j.resource.id,j.resource.original_filename)}catch(e:any){notice(e.message)}
  }
  async function deleteResource(r:any){
    const code=requestDeleteCode('الملف «'+r.original_filename+'»');if(!code)return;
    try{await api('/api/admin/resources/'+r.id,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:code})});setResources((x:any[])=>x.filter(y=>y.id!==r.id));setSelected(x=>x.filter(id=>id!==r.id));notice('تم حذف الملف من R2 وقاعدة البيانات ✓');await log('resource_deleted','resource',r.id,r.original_filename)}catch(e:any){notice(e.message)}
  }
  async function restoreResource(r:any){
    try{const j=await api(`/api/admin/resources/${r.id}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'restore',published:true})});setResources((x:any[])=>x.map(y=>y.id===r.id?j.resource:y));notice('تمت استعادة الملف ✓')}catch(e:any){notice(e.message)}
  }

  async function bulkDelete(){
    if(!selected.length)return;const code=requestDeleteCode(selected.length+' ملفات محددة');if(!code)return;
    try{const j=await api('/api/admin/resources/bulk',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'delete',ids:selected,confirm:code})});const ids=new Set(j.deleted||[]);setResources((x:any[])=>x.filter(y=>!ids.has(y.id)));setSelected(x=>x.filter(id=>!ids.has(id)));notice(j.failed?.length?`حُذف ${j.count} ملف؛ بقي ${j.failed.length} لم يكتمل حذفها. أعد المحاولة.`:`تم حذف ${j.count} ملفات من R2 وقاعدة البيانات ✓`);await log('resources_bulk_deleted','resource_batch','bulk',`${j.count} files`)}catch(e:any){notice(e.message)}
  }
  async function bulkMove(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();if(!selected.length){notice('حدّد الملفات أولًا');return}const fd=new FormData(e.currentTarget);
    try{const j=await api('/api/admin/resources/bulk',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'move',ids:selected,course_id:fd.get('course_id')||undefined,type:fd.get('type')||undefined,chapter:fd.get('chapter')||undefined})});notice(`تم نقل ${j.count} ملف${j.failed?.length?` · فشل ${j.failed.length}`:''}`);await log('resources_bulk_moved','resource_batch','bulk',`${j.count} files`);location.reload()}catch(e:any){notice(e.message)}
  }

  async function moderate(c:any,status:string){
    try{await api('/api/admin/student-comments',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:c.id,status})});setComments((x:any[])=>x.map(y=>y.id===c.id?{...y,status}:y));notice(status==='approved'?'تم اعتماد التعليق':'تم إخفاء التعليق');await log(`comment_${status}`,'comment',c.id,c.resources?.original_filename)}catch(e:any){notice(e.message)}
  }
  async function toggleStudent(st:any){
    try{const j=await api('/api/admin/students',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:st.id,active:!st.active})});setStudents((x:any[])=>x.map(y=>y.id===st.id?j.student:y));notice(j.student.active?'تم تفعيل الطالب':'تم تعطيل الطالب');await log(j.student.active?'student_enabled':'student_disabled','student',st.id,st.name)}catch(e:any){notice(e.message)}
  }

  async function addTraining(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();const form=e.currentTarget,fd=new FormData(form);
    try{const j=await api('/api/admin/training',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(fd.entries()))});setTraining((x:any[])=>[j.training,...x]);form.reset();notice('تمت إضافة الدورة ✓');await log('training_created','training',j.training.id,j.training.title)}catch(e:any){notice(e.message)}
  }
  async function saveTraining(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();if(!editingTraining)return;const fd=new FormData(e.currentTarget);
    try{const j=await api('/api/admin/training',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:editingTraining.id,title:fd.get('title'),description:fd.get('description'),registration_status:fd.get('registration_status'),starts_at:fd.get('starts_at')||null,registration_url:fd.get('registration_url'),image_url:fd.get('image_url'),sort_order:Number(fd.get('sort_order')||0),published:fd.get('published')==='on'})});setTraining((x:any[])=>x.map(y=>y.id===editingTraining.id?j.training:y));setEditingTraining(null);notice('تم تعديل الدورة ✓');await log('training_updated','training',j.training.id,j.training.title)}catch(e:any){notice(e.message)}
  }
  async function deleteTraining(t:any){
    const code=requestDeleteCode('الدورة «'+t.title+'»');if(!code)return;
    try{await api('/api/admin/training',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:t.id,confirm:code})});setTraining((x:any[])=>x.filter(y=>y.id!==t.id));notice('تم حذف الدورة ✓');await log('training_deleted','training',t.id,t.title)}catch(e:any){notice(e.message)}
  }
  async function restoreTraining(t:any){
    try{const j=await api('/api/admin/training',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:t.id,action:'restore',published:true})});setTraining((x:any[])=>x.map(y=>y.id===t.id?j.training:y));notice('تمت استعادة الدورة ✓')}catch(e:any){notice(e.message)}
  }

  async function saveSettings(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();const fd=new FormData(e.currentTarget);const body:any=Object.fromEntries(fd.entries());body.maintenance_mode=fd.get('maintenance_mode')==='on';
    try{const wasMaintenance=!!settings.maintenance_mode;const j=await api('/api/admin/site-settings',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});setSettings(j.settings);notice('تم حفظ إعدادات الموقع ✓');const action=wasMaintenance!==body.maintenance_mode?(body.maintenance_mode?'maintenance_enabled':'maintenance_disabled'):'site_settings_updated';await log(action,'site','public','Site settings')}catch(e:any){notice(e.message)}
  }

  const archivedCount=resources.filter((x:any)=>x.archived_at).length+courses.filter((x:any)=>x.archived_at).length+videos.filter((x:any)=>x.archived_at).length+members.filter((x:any)=>x.archived_at).length+training.filter((x:any)=>x.archived_at).length+topics.filter((x:any)=>x.active===false).length;
  return <TeamWorkspaceShell member={admin} active={tab} onSelect={selectTab}>
      {msg&&<div className="admin-toast" role="status">{msg}</div>}
      {tab==='dashboard'&&<MemberHome member={admin} resources={resources} videos={videos}/>}
      {tab==='mine'&&<section className="team-mine-page">
        <div className="admin-page-title"><div><h1>ملفاتي</h1><p>جميع الملفات التي رفعتها إلى CBC.</p></div></div>
        <div className="team-material-rows">{resources.filter((r:any)=>r.uploaded_by_member_id===admin.id&&!r.archived_at).map((r:any)=><TeamMaterialRow key={r.id} item={{...r,course_name:r.courses?.name||'',published:r.published}}/>)}
        {!resources.some((r:any)=>r.uploaded_by_member_id===admin.id&&!r.archived_at)&&<p className="team-home-muted">لا توجد ملفات مرفوعة بعد.</p>}</div>
      </section>}
      {tab==='upload'&&<section>
        <div className="admin-page-title"><div><h1>رفع ملف PDF</h1><p>أضف بيانات الملف، ثم ارفعه إلى مكتبة CBC.</p></div></div>
        <div className="admin-card"><PdfUploader courses={courses} members={members} topics={topics} onDone={(r:any)=>{setResources((x:any[])=>[r,...x]);log('resource_uploaded','resource',r.id,r.original_filename)}}/></div>
      </section>}
      {tab==='dashboard'&&admin.role==='primary_admin'&&<>
        <section className="presence-overview" aria-label="إحصائيات الحضور المباشر">
          <article><span className="presence-dot online"/><small>الطلاب المتصلون الآن</small><strong>{livePresence?.onlineStudents||0}</strong><em>حسابات فعلية · آخر 3 دقائق</em></article>
          <article><span className="presence-dot"/><small>الزوار الطلاب الفريدون</small><strong>{livePresence?.uniqueStudents||0}</strong><em>طالب واحد = زيارة فريدة واحدة</em></article>
          <article><span className="presence-dot online"/><small>أعضاء الفريق المتصلون</small><strong>{livePresence?.onlineMembers||0}</strong><em>آخر 3 دقائق</em></article>
          <article><span className="presence-dot"/><small>إجمالي أعضاء الفريق</small><strong>{livePresence?.totalMembers||0}</strong><em>الحسابات الفعالة</em></article>
        </section>
        <section className="presence-details" aria-label="تفاصيل الحضور">
          <article className="presence-panel">
            <div className="presence-panel-head"><div><h2>المتصلون الآن</h2><p>يتحدث تلقائيًا كل 30 ثانية.</p></div><span className="presence-live-badge"><i/>LIVE</span></div>
            <div className="presence-group"><h3>الطلاب <b>{livePresence?.onlineStudentList?.length||0}</b></h3>
              {(livePresence?.onlineStudentList||[]).length>0?<div className="presence-people">{livePresence.onlineStudentList.map((person:any)=><div className="presence-person" key={`student-${person.id}`}>
                {person.avatar_url?<img src={person.avatar_url} alt="" referrerPolicy="no-referrer"/>:<span className="presence-avatar-fallback">{String(person.name||'?').trim().slice(0,1)}</span>}
                <div><b>{person.name||'طالب'}</b><small>{person.email||''}</small></div><em>{relativePresenceTime(person.last_seen_at)}</em>
              </div>)}</div>:<p className="presence-empty">لا يوجد طلاب متصلون الآن.</p>}
            </div>
            <div className="presence-group"><h3>أعضاء الفريق <b>{livePresence?.onlineMemberList?.length||0}</b></h3>
              {(livePresence?.onlineMemberList||[]).length>0?<div className="presence-people">{livePresence.onlineMemberList.map((person:any)=><div className="presence-person" key={`member-${person.id}`}>
                <span className="presence-avatar-fallback team">{String(person.display_name||person.username||'?').trim().slice(0,1)}</span>
                <div><b>{person.display_name||person.username}</b><small>{person.member_code||person.username||''}</small></div><em>{relativePresenceTime(person.last_seen_at)}</em>
              </div>)}</div>:<p className="presence-empty">لا يوجد أعضاء فريق متصلون الآن.</p>}
            </div>
          </article>
          <article className="presence-panel">
            <div className="presence-panel-head"><div><h2>آخر الزوار</h2><p>آخر الطلاب المسجلين الذين استخدموا المكتبة.</p></div><span className="presence-count">{livePresence?.uniqueStudents||0} فريد</span></div>
            {(livePresence?.recentStudents||[]).length>0?<div className="presence-people recent">{livePresence.recentStudents.map((person:any)=><div className="presence-person" key={`recent-${person.id}`}>
              {person.avatar_url?<img src={person.avatar_url} alt="" referrerPolicy="no-referrer"/>:<span className="presence-avatar-fallback">{String(person.name||'?').trim().slice(0,1)}</span>}
              <div><b>{person.name||'طالب'}</b><small>{person.email||''}</small></div><em>{relativePresenceTime(person.last_seen_at)}</em>
            </div>)}</div>:<p className="presence-empty">سيظهر آخر الزوار هنا بعد تشغيل Analytics V2 ودخول الطلاب إلى المكتبة.</p>}
          </article>
        </section>
      </>}

      {tab==='multi-upload'&&<section>
        <div className="admin-page-title"><div><h1>رفع متعدد إلى R2</h1><p>اختر ملفات PDF للمادة وارفعها بالتتابع مباشرة إلى Cloudflare R2.</p></div></div>
        <div className="admin-card"><MultiPdfUploader courses={courses} members={members} topics={topics} onDone={(r:any)=>setResources((x:any[])=>[r,...x])}/></div>
      </section>}

      {tab==='content'&&<section>
        <div className="admin-page-title"><div><h1>إدارة الملفات</h1><p>راجع الملفات، عدّل البيانات، وانقل الملفات أو احذفها بحسب صلاحيتك.</p></div></div>
        {has(admin,'manage_courses')&&<div className="admin-card"><h2>إرسال تحديث مهم لمتابعي مادة</h2><form className="admin-form" onSubmit={sendCourseUpdate}><div className="form-grid"><label>المادة<select name="course_id" required>{activeCourses.map((c:any)=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>عنوان الإشعار<input name="title" required placeholder="تحديث مهم في المادة"/></label><label>الرابط (اختياري)<input name="href" placeholder="/course/..."/></label></div><label>الرسالة<textarea name="body" placeholder="اكتب التحديث للطلاب..."/></label><button className="admin-primary">إرسال للمتابعين</button></form></div>}
        <div className="admin-card">
          <div className="card-head"><h2>ملفات المكتبة</h2><input className="admin-search" value={q} onChange={e=>setQ(e.target.value)} placeholder="بحث..."/></div>
          {selected.length>0&&<div className="bulk-bar"><b>{selected.length} محدد</b>{has(admin,'edit_resources')&&<form onSubmit={bulkMove}><select name="course_id"><option value="">نفس المادة</option>{activeCourses.map((c:any)=><option key={c.id} value={c.id}>{c.name}</option>)}</select><select name="type"><option value="">نفس النوع</option>{Object.entries(RESOURCE_TYPE_LABELS).filter(([k])=>k!=='video').map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><input name="chapter" placeholder="فصل جديد (اختياري)"/><button>نقل المحدد</button></form>}{has(admin,'delete_resources')&&<button className="danger-btn" onClick={bulkDelete}>حذف {selected.length} ملف</button>}</div>}
          <div className="admin-table-wrap"><table><thead><tr><th></th><th>الملف</th><th>المادة</th><th>النوع</th><th>الفصل</th><th>المساهم</th><th></th></tr></thead><tbody>{visibleResources.map((r:any)=><tr key={r.id}><td><input type="checkbox" checked={selected.includes(r.id)} onChange={()=>setSelected(x=>x.includes(r.id)?x.filter(y=>y!==r.id):[...x,r.id])}/></td><td><b>{r.original_filename}</b></td><td>{r.courses?.name||courses.find((c:any)=>c.id===r.course_id)?.name||'-'}</td><td>{RESOURCE_TYPE_LABELS[r.type]||r.type}</td><td>{r.chapter||'-'}</td><td>{r.contributor_name||'-'}</td><td><div className="table-actions">{r.published&&<><a href={`/team/materials/${r.id}`} aria-label="معاينة الملف" title="معاينة"><Icon name="book" size={17}/></a><a href={`/api/resources/${r.id}/download`} aria-label="تنزيل الملف" title="تنزيل" download><Icon name="download" size={17}/></a></>}{has(admin,'edit_resources')&&<button type="button" onClick={()=>setEditingResource(r)} title="تعديل"><Icon name="edit" size={17}/></button>}{has(admin,'delete_resources')&&<button type="button" className="icon-danger" onClick={()=>deleteResource(r)} title="حذف"><Icon name="trash" size={17}/></button>}</div></td></tr>)}</tbody></table></div>
        </div>
      </section>}

      {tab==='courses'&&<section>
        <div className="admin-page-title"><h1>المواد</h1></div>
        <div className="admin-card"><h2>إضافة مادة</h2><form className="admin-form" onSubmit={createCourse}>
          <div className="official-course-picker">
            <label>اختيار من الخطة الرسمية
              <input list="cbc-curriculum-options" value={curriculumChoice} onChange={e=>setCurriculumChoice(e.target.value)} placeholder="اكتب اسم المساق أو رقمه"/>
              <datalist id="cbc-curriculum-options">{availableCurriculum.map((x:any)=><option key={x.id} value={`${x.code} — ${x.name}`}/>)}</datalist>
            </label>
            {selectedCurriculum?<div className="official-course-preview"><b>{selectedCurriculum.name}</b><span dir="ltr">{selectedCurriculum.code} · {selectedCurriculum.credits} ساعات</span><small>سيُحفظ الاسم الرسمي ويرتبط المساق بالخطة تلقائيًا.</small></div>:<small>اختياري: اختر مساقًا رسميًا لمنع اختلاف الأسماء. اتركه فارغًا فقط للمواد غير الموجودة في الخطة.</small>}
          </div>
          <input type="hidden" name="curriculum_course_id" value={selectedCurriculum?.id||''}/>
          <div className="form-grid">
            <label>اسم المادة{selectedCurriculum?<input name="name" value={selectedCurriculum.name} readOnly/>:<input name="name" required/>}</label>
            <label>Slug<input name="slug" placeholder={selectedCurriculum?`course-${selectedCurriculum.code}`:'critical-care'}/></label>
            <label>التصنيف<select name="category"><option value="basic">أساسية</option><option value="clinical">سريرية</option><option value="support">مساندة</option><option value="all">أخرى</option></select></label>
            <label>الأيقونة<select name="icon_key"><option value="heart">قلب</option><option value="lungs">رئة</option><option value="mother">أم</option><option value="brain">دماغ</option><option value="pill">دواء</option><option value="apple">تغذية</option><option value="research">بحث</option><option value="book">كتاب</option></select></label>
            <label>ترتيب<input name="sort_order" type="number" defaultValue="0"/></label>
          </div>
          <label>وصف قصير<input name="short_description"/></label><label>وصف المادة<textarea name="description"/></label>
          <button className="admin-primary" disabled={busy}>إضافة المادة</button>
        </form></div>
        <div className="admin-grid-cards">{activeCourses.map((c:any)=><form className="manage-course-form" key={c.id} onSubmit={e=>saveCourse(e,c)}><div className="form-grid compact-grid"><label>الاسم<input name="name" defaultValue={c.name}/></label><label>Slug<input name="slug" defaultValue={c.slug}/></label><label>التصنيف<select name="category" defaultValue={c.category||'all'}><option value="basic">أساسية</option><option value="clinical">سريرية</option><option value="support">مساندة</option><option value="all">أخرى</option></select></label><label>Icon<select name="icon_key" defaultValue={c.icon_key||'book'}><option value="heart">قلب</option><option value="lungs">رئة</option><option value="mother">أم</option><option value="brain">دماغ</option><option value="pill">دواء</option><option value="apple">تغذية</option><option value="research">بحث</option><option value="book">كتاب</option></select></label><label>ترتيب<input name="sort_order" type="number" defaultValue={c.sort_order||0}/></label><label>وصف قصير<input name="short_description" defaultValue={c.short_description||''}/></label></div><label>وصف المادة<textarea name="description" defaultValue={c.description||''}/></label><label className="publish-check"><input type="checkbox" name="published" defaultChecked={c.published}/> ظاهر للطلاب</label><div className="form-actions"><button>حفظ</button><button type="button" className="danger-btn" onClick={()=>deleteCourse(c)}>حذف</button></div></form>)}</div>
      </section>}

      {tab==='topics'&&<section>
        <div className="admin-page-title"><h1>الفصول / الموضوعات</h1></div>
        <div className="admin-card"><form className="admin-form" onSubmit={addTopic}><div className="form-grid"><label>المادة<select name="course_id" required>{activeCourses.map((c:any)=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>اسم الفصل<input name="name" required/></label><label>الترتيب<input name="sort_order" type="number" defaultValue="0"/></label></div><button className="admin-primary">إضافة</button></form></div>
        <div className="admin-grid-cards">{activeTopics.map((t:any)=><article className="manage-tile" key={t.id}><div><b>{t.name}</b><small>{courses.find((c:any)=>c.id===t.course_id)?.name||''}</small></div><div className="table-actions"><button type="button" onClick={()=>setEditingTopic(t)}><Icon name="edit" size={17}/></button><button type="button" className="icon-danger" onClick={()=>deleteTopic(t)}><Icon name="trash" size={17}/></button></div></article>)}</div>
      </section>}

      {tab==='videos'&&<section>
        <div className="admin-page-title"><h1>المقاطع فيديو</h1></div>
        <div className="admin-card"><form className="admin-form" onSubmit={addVideo}><div className="form-grid"><label>المادة<select name="course_id" required>{activeCourses.map((c:any)=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Topic<input name="topic"/></label><label>العنوان<input name="title" required/></label><label>رابط YouTube<input name="youtube_url" type="url" required/></label><label>المساهم<select name="contributor_member_id">{members.filter((m:any)=>!m.archived_at).map((m:any)=><option key={m.id} value={m.id}>{m.display_name||m.username}</option>)}</select></label></div><button className="admin-primary">نشر الفيديو</button></form></div>
        <div className="admin-grid-cards">{activeVideos.map((v:any)=><article className="manage-tile" key={v.id}><div><b>{v.title}</b><small>{v.courses?.name||courses.find((c:any)=>c.id===v.course_id)?.name} · {v.contributor_name||''}</small></div><div className="table-actions">{has(admin,'edit_videos')&&<button type="button" onClick={()=>setEditingVideo(v)}><Icon name="edit" size={17}/></button>}{has(admin,'delete_videos')&&<button type="button" className="danger-btn" onClick={()=>deleteVideo(v)}>حذف</button>}</div></article>)}</div>
      </section>}


      {tab==='members'&&<section>
        <div className="admin-page-title"><div><h1>أعضاء الفريق</h1><p>اكتب اسم العضو والـRole؛ النظام يولّد Member ID وUsername وTemporary Password تلقائيًا.</p></div></div>
        <div className="admin-card"><form className="admin-form" onSubmit={createMember}><div className="form-grid"><label>اسم العضو<input name="display_name" required placeholder="مثال: أحمد الجعفري"/></label><label>Role<select name="role"><option value="member">Member</option><option value="co_leader">Co-Leader</option><option value="leader">Leader</option></select></label><label>University ID (اختياري)<input name="university_id"/></label></div><button className="admin-primary" disabled={busy}>إنشاء الحساب تلقائيًا</button></form></div>
        {credential&&<div className="credential-card"><div><h2>رسالة العضو جاهزة للنسخ</h2><p>كلمة المرور المؤقتة لا تُخزن كنص؛ انسخ الرسالة الآن وأرسلها للعضو.</p></div><pre>{credential.copy_message}</pre><button type="button" onClick={async()=>{await navigator.clipboard.writeText(credential.copy_message);notice('تم نسخ الرسالة ✓')}}>نسخ الرسالة كاملة</button><button type="button" className="text-btn" onClick={()=>setCredential(null)}>إغلاق</button></div>}
        <div className="admin-table-wrap admin-card"><table><thead><tr><th>العضو</th><th>Member ID</th><th>Username</th><th>Role</th><th>الحالة</th><th></th></tr></thead><tbody>{activeMembers.map((m:any)=><tr key={m.id}><td><b>{m.display_name||m.username}</b></td><td>{m.member_code||'-'}</td><td><code>{m.username}</code></td><td><select value={m.role} onChange={e=>updateMemberRole(m,e.target.value)}><option value="member">Member</option><option value="co_leader">Co-Leader</option><option value="leader">Leader</option></select></td><td>{m.must_change_password?'بانتظار تغيير كلمة المرور':m.active?'فعال':'معطّل'}</td><td><div className="table-actions"><button type="button" className={m.active?'danger-btn':''} onClick={()=>toggleMember(m)}>{m.active?'تعطيل':'تفعيل'}</button>{admin.role==='primary_admin'&&<button type="button" onClick={()=>resetPassword(m)}>إعادة تعيين كلمة المرور</button>}<button type="button" className="danger-btn" onClick={()=>deleteMember(m)}>حذف</button></div></td></tr>)}</tbody></table></div>
      </section>}

      {tab==='stats'&&<section><div className="admin-page-title"><h1>إحصائيات مساهمات الأعضاء</h1></div><div className="stats-grid">{(stats||[]).map((m:any)=><article className="stat-member" key={m.id}><div><b>{m.display_name||m.username}</b><small>{m.member_code} · {ROLE_LABELS[m.role]||m.role}</small></div><strong>{m.total}</strong><span>إجمالي المساهمات</span><div className="mini-stats"><em>PDF {m.total_resources}</em><em>Videos {m.total_videos}</em><em>هذا الشهر {m.this_month}</em><em>ملخصات {m.by_type?.summary||0}</em><em>تفريغات {m.by_type?.transcript||0}</em><em>أسئلة {(m.by_type?.previous_years||0)+(m.by_type?.suggested||0)}</em><em>شرائح {m.by_type?.slides||0}</em><em>ملاحظات {m.by_type?.notes||0}</em><em>مراجع {m.by_type?.references||0}</em></div><small>آخر مساهمة: {m.last_contribution?new Date(m.last_contribution).toLocaleDateString('ar-JO'):'—'}</small></article>)}</div></section>}

      {tab==='students'&&<section><div className="admin-page-title"><h1>الطلاب</h1></div><div className="admin-table-wrap admin-card"><table><thead><tr><th>الطالب</th><th>Email</th><th>آخر دخول</th><th>نشاط</th><th></th></tr></thead><tbody>{students.map((st:any)=><tr key={st.id}><td><b>{st.name}</b></td><td>{st.email}</td><td>{st.last_login_at?new Date(st.last_login_at).toLocaleString('ar-JO'):'-'}</td><td>{st.downloads||0} تحميل · {st.ratings||0} تقييم · {st.comments||0} تعليق</td><td><button type="button" className={st.active?'danger-btn':''} onClick={()=>toggleStudent(st)}>{st.active?'تعطيل':'تفعيل'}</button></td></tr>)}</tbody></table></div></section>}

      {tab==='comments'&&<section><div className="admin-page-title"><h1>Moderation التعليقات</h1></div><div className="comment-moderation">{comments.filter((c:any)=>c.status==='pending'&&!c.deleted_at).map((c:any)=><article className="admin-card" key={c.id}><div><b>{c.students?.name||'Student'}</b><small>{c.resources?.original_filename}</small></div><p>{c.body}</p><div><button type="button" onClick={()=>moderate(c,'approved')}>اعتماد</button><button type="button" className="danger-btn" onClick={()=>moderate(c,'hidden')}>إخفاء</button></div></article>)}{!comments.some((c:any)=>c.status==='pending'&&!c.deleted_at)&&<div className="empty-admin">لا توجد تعليقات بانتظار المراجعة.</div>}</div></section>}

      {tab==='teamlog'&&<section><div className="admin-page-title"><h1>نشاط الفريق</h1></div><div className="log-list">{(activityLogs||[]).map((l:any)=><article key={l.id}><b>{l.actor_name||l.actor_username}</b><span>{l.action}</span><small>{l.entity_label||l.entity_type||''} · {new Date(l.created_at).toLocaleString('ar-JO')}</small></article>)}</div></section>}
      {tab==='studentlog'&&<section><div className="admin-page-title"><h1>نشاط الطلاب</h1></div><div className="log-list">{(studentLogs||[]).map((l:any)=><article key={l.id}><b>{l.students?.name||'Student'}</b><span>{l.action}</span><small>{l.resources?.original_filename||''} · {new Date(l.created_at).toLocaleString('ar-JO')}</small></article>)}</div></section>}

      {tab==='training'&&<section>
        <div className="admin-page-title"><h1>الدورات</h1></div>
        <div className="admin-card"><form className="admin-form" onSubmit={addTraining}><div className="form-grid"><label>اسم الدورة<input name="title" required/></label><label>الحالة<select name="registration_status"><option value="active">التسجيل متاح</option><option value="coming_soon">قريبًا</option><option value="closed">مغلق</option></select></label><label>التاريخ<input name="starts_at" type="datetime-local"/></label><label>رابط التسجيل<input name="registration_url" type="url"/></label><label>صورة (URL)<input name="image_url" type="url"/></label><label>الترتيب<input name="sort_order" type="number" defaultValue="0"/></label></div><label>الوصف<textarea name="description"/></label><button className="admin-primary">إضافة الدورة</button></form></div>
        <div className="admin-grid-cards">{activeTraining.map((t:any)=><article className="manage-tile" key={t.id}><div><b>{t.title}</b><small>{statusLabel(t.registration_status)} · {t.starts_at?new Date(t.starts_at).toLocaleDateString('ar-JO'):'دون تاريخ'}</small></div><div className="table-actions"><button type="button" onClick={()=>setEditingTraining(t)}><Icon name="edit" size={17}/></button><button type="button" className="danger-btn" onClick={()=>deleteTraining(t)}>حذف</button></div></article>)}</div>
      </section>}

      {tab==='archive'&&<section>
        <div className="admin-page-title"><div><h1>المحتوى السابق</h1><p>المحتوى المحذوف سابقًا من النظام القديم: يمكنك استعادته أو حذفه برمز 6916.</p></div></div>
        <div className="archive-columns">
          {courses.some((x:any)=>x.archived_at)&&<div className="admin-card"><h2>المواد السابقة</h2>{courses.filter((x:any)=>x.archived_at).map((c:any)=><div className="archive-row" key={c.id}><span><b>{c.name}</b><small>{c.slug}</small></span><div><button type="button" onClick={()=>restoreCourse(c)}>استعادة</button>{has(admin,'manage_courses')&&<button type="button" className="danger-btn" onClick={()=>deleteCourse(c)}>حذف</button>}</div></div>)}</div>}
          {resources.some((x:any)=>x.archived_at)&&<div className="admin-card"><h2>الملفات السابقة</h2>{resources.filter((x:any)=>x.archived_at).map((r:any)=><div className="archive-row" key={r.id}><span><b>{r.original_filename}</b><small>{RESOURCE_TYPE_LABELS[r.type]||r.type}</small></span><div>{has(admin,'edit_resources')&&<button type="button" onClick={()=>restoreResource(r)}>استعادة</button>}{has(admin,'delete_resources')&&<button type="button" className="danger-btn" onClick={()=>deleteResource(r)}>حذف</button>}</div></div>)}</div>}
          {videos.some((x:any)=>x.archived_at)&&<div className="admin-card"><h2>المقاطع فيديو السابقة</h2>{videos.filter((x:any)=>x.archived_at).map((v:any)=><div className="archive-row" key={v.id}><span><b>{v.title}</b><small>{v.contributor_name||''}</small></span><div>{has(admin,'edit_videos')&&<button type="button" onClick={()=>restoreVideo(v)}>استعادة</button>}{has(admin,'delete_videos')&&<button type="button" className="danger-btn" onClick={()=>deleteVideo(v)}>حذف</button>}</div></div>)}</div>}
          {members.some((x:any)=>x.archived_at)&&<div className="admin-card"><h2>الأعضاء السابقون</h2>{members.filter((x:any)=>x.archived_at).map((m:any)=><div className="archive-row" key={m.id}><span><b>{m.display_name||m.username}</b><small>{m.member_code} · {m.username}</small></span><div><button type="button" onClick={()=>restoreMember(m)}>استعادة</button>{has(admin,'manage_users')&&<button type="button" className="danger-btn" onClick={()=>deleteMember(m)}>حذف</button>}</div></div>)}</div>}
          {training.some((x:any)=>x.archived_at)&&<div className="admin-card"><h2>الدورات السابقة</h2>{training.filter((x:any)=>x.archived_at).map((t:any)=><div className="archive-row" key={t.id}><span><b>{t.title}</b><small>{statusLabel(t.registration_status)}</small></span><div><button type="button" onClick={()=>restoreTraining(t)}>استعادة</button>{has(admin,'manage_training')&&<button type="button" className="danger-btn" onClick={()=>deleteTraining(t)}>حذف</button>}</div></div>)}</div>}
          {topics.some((x:any)=>x.active===false)&&<div className="admin-card"><h2>Chapters مخفية</h2>{topics.filter((x:any)=>x.active===false).map((t:any)=><div className="archive-row" key={t.id}><span><b>{t.name}</b><small>{courses.find((c:any)=>c.id===t.course_id)?.name||''}</small></span><div><button type="button" onClick={()=>restoreTopic(t)}>استعادة</button><button type="button" className="danger-btn" onClick={()=>deleteTopic(t)}>حذف</button></div></div>)}</div>}
          {!archivedCount&&<div className="empty-admin">المحتوى السابق فارغ.</div>}
        </div>
      </section>}

      {tab==='settings'&&<section><div className="admin-page-title"><h1>إعدادات الموقع</h1></div>{admin.role==='primary_admin'&&<PrimaryAdminPasswordPanel/>}<div className="admin-card"><form className="admin-form" onSubmit={saveSettings}><div className="form-grid"><label>اسم الموقع<input name="site_name" defaultValue={settings.site_name}/></label><label>عنوان الـHero<input name="hero_title" defaultValue={settings.hero_title}/></label></div><label>النص التعريفي<textarea name="hero_subtitle" defaultValue={settings.hero_subtitle}/></label><div className="form-grid"><label>Instagram<input name="instagram_url" defaultValue={settings.instagram_url}/></label><label>Facebook<input name="facebook_url" defaultValue={settings.facebook_url}/></label><label>YouTube<input name="youtube_url" defaultValue={settings.youtube_url}/></label><label>Telegram<input name="telegram_url" defaultValue={settings.telegram_url}/></label><label>WhatsApp<input name="whatsapp_url" defaultValue={settings.whatsapp_url}/></label></div><div className="maintenance-box"><label className="switch-row"><input type="checkbox" name="maintenance_mode" defaultChecked={!!settings.maintenance_mode}/><span>Maintenance Mode</span></label><label>عنوان الصيانة<input name="maintenance_title" defaultValue={settings.maintenance_title}/></label><label>رسالة الصيانة<textarea name="maintenance_message" defaultValue={settings.maintenance_message}/></label></div><button className="admin-primary">حفظ الإعدادات</button></form></div></section>}

      {editingResource&&<div className="admin-modal-backdrop" onClick={()=>setEditingResource(null)}><form className="admin-modal" onClick={e=>e.stopPropagation()} onSubmit={saveResource}><div className="card-head"><h2>تعديل الملف</h2><button type="button" className="text-btn" onClick={()=>setEditingResource(null)}>إغلاق</button></div><p>{editingResource.original_filename}</p><div className="form-grid"><label>المادة<select name="course_id" defaultValue={editingResource.course_id}>{activeCourses.map((c:any)=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>النوع<select name="type" defaultValue={editingResource.type}>{Object.entries(RESOURCE_TYPE_LABELS).filter(([k])=>k!=='video').map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>الفصل<input name="chapter" defaultValue={editingResource.chapter||''}/></label><label>المساهم<select name="contributor_member_id" defaultValue={editingResource.contributor_member_id||admin.id}>{members.filter((m:any)=>!m.archived_at).map((m:any)=><option key={m.id} value={m.id}>{m.display_name||m.username}</option>)}</select></label></div><label className="publish-check"><input type="checkbox" name="published" defaultChecked={editingResource.published}/> منشور للطلاب</label><button className="admin-primary">حفظ التعديلات</button></form></div>}

      {editingTopic&&<div className="admin-modal-backdrop" onClick={()=>setEditingTopic(null)}><form className="admin-modal" onClick={e=>e.stopPropagation()} onSubmit={saveTopic}><div className="card-head"><h2>تعديل الفصل</h2><button type="button" className="text-btn" onClick={()=>setEditingTopic(null)}>إغلاق</button></div><div className="form-grid"><label>المادة<select name="course_id" defaultValue={editingTopic.course_id}>{activeCourses.map((c:any)=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>اسم الفصل<input name="name" defaultValue={editingTopic.name}/></label><label>الترتيب<input name="sort_order" type="number" defaultValue={editingTopic.sort_order||0}/></label></div><button className="admin-primary">حفظ التعديلات</button></form></div>}

      {editingVideo&&<div className="admin-modal-backdrop" onClick={()=>setEditingVideo(null)}><form className="admin-modal" onClick={e=>e.stopPropagation()} onSubmit={saveVideo}><div className="card-head"><h2>تعديل الفيديو</h2><button type="button" className="text-btn" onClick={()=>setEditingVideo(null)}>إغلاق</button></div><div className="form-grid"><label>المادة<select name="course_id" defaultValue={editingVideo.course_id}>{activeCourses.map((c:any)=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Topic<input name="topic" defaultValue={editingVideo.topic||''}/></label><label>العنوان<input name="title" defaultValue={editingVideo.title}/></label><label>رابط YouTube<input name="youtube_url" type="url" defaultValue={editingVideo.youtube_url}/></label><label>المساهم<select name="contributor_member_id" defaultValue={editingVideo.contributor_member_id||admin.id}>{members.filter((m:any)=>!m.archived_at).map((m:any)=><option key={m.id} value={m.id}>{m.display_name||m.username}</option>)}</select></label></div><label className="publish-check"><input type="checkbox" name="published" defaultChecked={editingVideo.published}/> منشور للطلاب</label><button className="admin-primary">حفظ التعديلات</button></form></div>}

      {editingTraining&&<div className="admin-modal-backdrop" onClick={()=>setEditingTraining(null)}><form className="admin-modal" onClick={e=>e.stopPropagation()} onSubmit={saveTraining}><div className="card-head"><h2>تعديل الدورة</h2><button type="button" className="text-btn" onClick={()=>setEditingTraining(null)}>إغلاق</button></div><div className="form-grid"><label>اسم الدورة<input name="title" defaultValue={editingTraining.title}/></label><label>الحالة<select name="registration_status" defaultValue={editingTraining.registration_status}><option value="active">التسجيل متاح</option><option value="coming_soon">قريبًا</option><option value="closed">مغلق</option></select></label><label>التاريخ<input name="starts_at" type="datetime-local" defaultValue={editingTraining.starts_at?new Date(editingTraining.starts_at).toISOString().slice(0,16):''}/></label><label>رابط التسجيل<input name="registration_url" type="url" defaultValue={editingTraining.registration_url||''}/></label><label>صورة (URL)<input name="image_url" type="url" defaultValue={editingTraining.image_url||''}/></label><label>الترتيب<input name="sort_order" type="number" defaultValue={editingTraining.sort_order||0}/></label></div><label>الوصف<textarea name="description" defaultValue={editingTraining.description||''}/></label><label className="publish-check"><input type="checkbox" name="published" defaultChecked={editingTraining.published}/> منشورة للطلاب</label><button className="admin-primary">حفظ التعديلات</button></form></div>}
  </TeamWorkspaceShell>;
}
