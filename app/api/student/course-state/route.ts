import {NextResponse} from 'next/server';
import {currentStudent} from '../../../../lib/student-auth';
import {supabaseAdmin} from '../../../../lib/supabase';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function readProgress(studentId:string){
  const sb=supabaseAdmin();
  const {data:enrollment,error:enrollmentError}=await sb.from('student_curriculum_enrollments')
    .select('version_id,revision,language_track').eq('student_id',studentId).maybeSingle();
  if(enrollmentError)throw enrollmentError;
  if(!enrollment)return {versionId:null,revision:0,track:null,progress:{}};
  const {data:states,error:statesError}=await sb.from('student_course_state')
    .select('status,curriculum_courses!inner(code,version_id)')
    .eq('student_id',studentId)
    .eq('curriculum_courses.version_id',enrollment.version_id);
  if(statesError)throw statesError;
  const progress:Record<string,'completed'|'current'>={};
  for(const row of states||[]){
    const course=Array.isArray(row.curriculum_courses)?row.curriculum_courses[0]:row.curriculum_courses;
    if(course?.code&&(row.status==='completed'||row.status==='current'))progress[course.code]=row.status;
  }
  return {versionId:enrollment.version_id,revision:Number(enrollment.revision)||0,track:enrollment.language_track==='german'||enrollment.language_track==='english'?enrollment.language_track:null,progress};
}

export async function GET(){
  const session=await currentStudent();
  if(!session)return NextResponse.json({error:'Unauthorized'},{status:401});
  try{return NextResponse.json(await readProgress(session.student.id),{headers:{'Cache-Control':'no-store'}})}
  catch{return NextResponse.json({error:'Could not load academic progress'},{status:500,headers:{'Cache-Control':'no-store'}})}
}

export async function POST(req:Request){
  const session=await currentStudent();
  if(!session)return NextResponse.json({error:'Unauthorized'},{status:401});
  let body:any;
  try{body=await req.json()}catch{return NextResponse.json({error:'Invalid request'},{status:400})}
  const courseId=body?.courseId===null?null:String(body?.courseId||'');
  const versionId=String(body?.versionId||'');
  const status=body?.status===null?null:String(body?.status||'');
  const updateTrack=body?.updateTrack===true;
  const languageTrack=body?.languageTrack===null?null:String(body?.languageTrack||'');
  const expectedRevision=Number(body?.expectedRevision);
  if(!uuid.test(versionId)||courseId!==null&&!uuid.test(courseId)||courseId===null&&!updateTrack||
    status!==null&&!['completed','current'].includes(status)||updateTrack&&languageTrack!==null&&!['german','english'].includes(languageTrack)||
    !Number.isSafeInteger(expectedRevision)||expectedRevision<0){
    return NextResponse.json({error:'Invalid academic progress update'},{status:400});
  }
  const {data,error}=await supabaseAdmin().rpc('cbc_save_academic_progress',{
    p_student_id:session.student.id,p_version_id:versionId,p_course_id:courseId,p_status:status,
    p_language_track:languageTrack,p_update_track:updateTrack,p_expected_revision:expectedRevision
  });
  if(error){
    if(error.code==='40001'||/revision_conflict|version_conflict/.test(error.message||'')){
      try{return NextResponse.json({error:'Academic progress changed in another session',current:await readProgress(session.student.id)},{status:409})}
      catch{return NextResponse.json({error:'Academic progress changed in another session'},{status:409})}
    }
    if(error.code==='23503')return NextResponse.json({error:'Course is not in the active curriculum'},{status:404});
    return NextResponse.json({error:'Could not save academic progress'},{status:500});
  }
  const first=Array.isArray(data)?data[0]:data;
  return NextResponse.json({ok:true,revision:Number(first?.new_revision??expectedRevision+1),status,languageTrack:updateTrack?languageTrack:undefined});
}
