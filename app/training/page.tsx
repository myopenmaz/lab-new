import StudentFrame from '../../components/StudentFrame';
import TrainingBrowser from '../../components/TrainingBrowser';
import {requireStudent,unreadNotifications} from '../../lib/student-page';
import {supabaseAdmin} from '../../lib/supabase';

export const dynamic='force-dynamic';

export default async function TrainingPage(){
  const s=await requireStudent();
  const sb=supabaseAdmin();
  const [unread,tR]=await Promise.all([
    unreadNotifications(s.student.id),
    sb.from('training_courses').select('*').eq('published',true).is('archived_at',null).order('sort_order').order('starts_at',{ascending:false}).limit(300)
  ]);
  return <StudentFrame student={s.student} unread={unread} active="/training" title="الدورات">
    <TrainingBrowser items={tR.data||[]}/>
  </StudentFrame>;
}
