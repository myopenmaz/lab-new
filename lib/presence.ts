import {supabaseAdmin} from './supabase';

function one<T=any>(value:any):T|null{
  if(Array.isArray(value)) return (value[0]||null) as T|null;
  return (value||null) as T|null;
}

export async function getPresenceSnapshot(){
  const sb=supabaseAdmin();
  const cutoff=new Date(Date.now()-3*60*1000).toISOString();

  const [studentCountR,studentPresenceR,memberPresenceR,membersR,registeredStudentsR]=await Promise.all([
    sb.from('student_presence').select('student_id',{count:'exact',head:true}),
    sb.from('student_presence')
      .select('student_id,first_seen_at,last_seen_at,students(id,name,email,avatar_url,active)')
      .order('last_seen_at',{ascending:false})
      .limit(30),
    sb.from('member_presence').select('member_id,last_seen_at').gte('last_seen_at',cutoff),
    sb.from('admin_users')
      .select('id,username,display_name,member_code,role,active,archived_at')
      .neq('role','primary_admin')
      .eq('active',true)
      .is('archived_at',null),
    sb.from('students').select('id',{count:'exact',head:true}).eq('active',true)
  ]);

  const activeMembers=membersR.data||[];
  const memberMap=new Map(activeMembers.map((m:any)=>[m.id,m]));
  const onlineMembers=(memberPresenceR.data||[])
    .map((p:any)=>({...(memberMap.get(p.member_id)||{}),last_seen_at:p.last_seen_at}))
    .filter((m:any)=>m.id)
    .sort((a:any,b:any)=>String(b.last_seen_at).localeCompare(String(a.last_seen_at)));

  const normalizedStudents=(studentPresenceR.data||[]).map((p:any)=>{
    const student:any=one(p.students);
    return student?{
      id:student.id,
      name:student.name,
      email:student.email,
      avatar_url:student.avatar_url,
      active:student.active,
      first_seen_at:p.first_seen_at,
      last_seen_at:p.last_seen_at
    }:null;
  }).filter(Boolean) as any[];

  const onlineStudents=normalizedStudents.filter((s:any)=>s.active!==false&&s.last_seen_at>=cutoff);

  return {
    onlineStudents:onlineStudents.length,
    uniqueStudents:studentCountR.count||0,
    registeredStudents:registeredStudentsR.count||0,
    onlineMembers:onlineMembers.length,
    totalMembers:activeMembers.length,
    onlineStudentList:onlineStudents.slice(0,20),
    onlineMemberList:onlineMembers.slice(0,20),
    recentStudents:normalizedStudents.slice(0,20),
    cutoff
  };
}
