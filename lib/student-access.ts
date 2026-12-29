import {supabaseAdmin} from './supabase';

export async function publishedResource(id:string){
  const {data}=await supabaseAdmin().from('resources').select('id,course_id').eq('id',id).eq('published',true).is('archived_at',null).maybeSingle();
  if(!data) return null;
  const {data:course}=await supabaseAdmin().from('courses').select('id').eq('id',data.course_id).eq('published',true).is('archived_at',null).maybeSingle();
  return course?data:null;
}

export async function publishedCourse(id:string){
  const {data}=await supabaseAdmin().from('courses').select('id').eq('id',id).eq('published',true).is('archived_at',null).maybeSingle();
  return data;
}
