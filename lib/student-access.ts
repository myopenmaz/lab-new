import {dbAdmin} from './db';

export async function publishedResource(id:string){
  const {data}=await dbAdmin().from('resources').select('id,course_id').eq('id',id).eq('published',true).is('archived_at',null).maybeSingle();
  if(!data) return null;
  const {data:course}=await dbAdmin().from('courses').select('id').eq('id',data.course_id).eq('published',true).is('archived_at',null).maybeSingle();
  return course?data:null;
}

export async function publishedCourse(id:string){
  const {data}=await dbAdmin().from('courses').select('id').eq('id',id).eq('published',true).is('archived_at',null).maybeSingle();
  return data;
}
