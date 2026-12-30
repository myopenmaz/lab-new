import {NextResponse} from 'next/server';import {currentStudent,logStudentActivity,clearStudentSession} from '../../../../lib/student-auth';
export async function POST(){const s=await currentStudent();if(s)await logStudentActivity(s.student.id,'logout');await clearStudentSession();return NextResponse.json({ok:true});}
