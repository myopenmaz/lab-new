import { supabaseAdmin } from './supabase';

export async function notifyCourseFollowers(courseId:string, payload:{kind?:string,title:string,body?:string,href?:string,entityType?:string,entityId?:string}){
  const sb=supabaseAdmin();
  const {data:follows}=await sb.from('student_course_follows').select('student_id').eq('course_id',courseId);
  if(!follows?.length) return 0;
  const rows=follows.map((f:any)=>({
    student_id:f.student_id, course_id:courseId, kind:payload.kind||'update', title:payload.title,
    body:payload.body||null, href:payload.href||null, entity_type:payload.entityType||null, entity_id:payload.entityId||null
  }));
  const {error}=await sb.from('student_notifications').insert(rows);
  if(error){ console.error('Notification insert failed',error.message); return 0; }
  return rows.length;
}
