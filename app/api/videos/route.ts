import { NextResponse } from 'next/server';
import { currentAdmin, can } from '../../../lib/auth';
import { supabaseAdmin } from '../../../lib/supabase';
import { notifyCourseFollowers } from '../../../lib/notifications';

function validYoutubeUrl(value:string){
  try{
    const url=new URL(value);
    return ['youtube.com','www.youtube.com','youtu.be','m.youtube.com'].includes(url.hostname);
  }catch{return false;}
}

export async function POST(req:Request){
  const admin=await currentAdmin();
  if(!admin||!can(admin,'add_videos')) return NextResponse.json({error:'Forbidden'},{status:403});

  const body=await req.json();
  const courseId=String(body.course_id||'');
  const title=String(body.title||'').trim();
  const youtubeUrl=String(body.youtube_url||'').trim();
  const topic=String(body.topic||'').trim();
  if(!courseId||!title||!validYoutubeUrl(youtubeUrl)){
    return NextResponse.json({error:'Course, title and a valid YouTube URL are required'},{status:400});
  }

  const sb=supabaseAdmin();
  let contributorId=String(body.contributor_member_id||admin.admin_users.id);
  let {data:member}=await sb.from('admin_users').select('id,display_name,username').eq('id',contributorId).maybeSingle();
  if(!member){ contributorId=admin.admin_users.id; member=admin.admin_users; }

  const {data,error}=await sb.from('videos').insert({
    course_id:courseId,
    topic,
    title,
    youtube_url:youtubeUrl,
    published:true,
    archived_at:null,
    contributor_member_id:contributorId,
    contributor_name:member.display_name||member.username,
    updated_at:new Date().toISOString()
  }).select('*,courses(name)').single();
  if(error) return NextResponse.json({error:error.message},{status:500});

  const course:any=Array.isArray(data.courses)?data.courses[0]:data.courses;
  await Promise.allSettled([
    notifyCourseFollowers(courseId,{
      kind:'video',
      title:`فيديو جديد في ${course?.name||'المادة'}`,
      body:title,
      href:youtubeUrl,
      entityType:'video',
      entityId:data.id
    }),
    sb.from('activity_logs').insert({
      actor_user_id:admin.admin_users.id,
      actor_username:admin.admin_users.username,
      actor_name:admin.admin_users.display_name||admin.admin_users.username,
      action:'video_created',
      entity_type:'video',
      entity_id:data.id,
      entity_label:title,
      details:{course_id:courseId}
    })
  ]);

  return NextResponse.json({ok:true,video:data});
}
