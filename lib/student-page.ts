import {redirect} from 'next/navigation';import {currentStudent} from './student-auth';import {supabaseAdmin} from './supabase';import {getSiteSettings} from './site';
export async function requireStudent(){const [s,settings]=await Promise.all([currentStudent(),getSiteSettings()]);if(settings.maintenance_mode)redirect('/maintenance');if(!s)redirect('/');return s;}
export async function unreadNotifications(studentId:string){const {count}=await supabaseAdmin().from('student_notifications').select('id',{count:'exact',head:true}).eq('student_id',studentId).is('read_at',null);return count||0;}
