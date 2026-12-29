import type {supabaseAdmin} from './supabase';

type Database=ReturnType<typeof supabaseAdmin>;
type Failure={ok:false;status:number;error:string};
type Success={ok:true};

/** Keep the database record until its private R2 object is gone. */
export async function deleteResourceWithObject(
  sb:Database,
  id:string,
  removeObject:(key:string)=>Promise<void>
):Promise<Failure|Success>{
  const {data:item,error:lookupError}=await sb.from('resources')
    .select('id,storage_key,published,deleting_at').eq('id',id).maybeSingle();
  if(lookupError){
    console.error('CBC resource deletion lookup failed',{id,code:lookupError.code});
    return {ok:false,status:500,error:'تعذر التحقق من الملف'};
  }
  if(!item)return {ok:false,status:404,error:'الملف غير موجود'};

  // A pending deletion stays hidden, even if this request fails or must be retried.
  if(!item.deleting_at){
    const {data:reserved,error:reserveError}=await sb.from('resources')
      .update({published:false,deleting_at:new Date().toISOString()})
      .eq('id',id).eq('storage_key',item.storage_key).is('deleting_at',null)
      .select('id').maybeSingle();
    if(reserveError||!reserved){
      console.error('CBC resource deletion reservation failed',{id,code:reserveError?.code});
      return {ok:false,status:409,error:'تغير الملف أثناء الحذف؛ أعد المحاولة'};
    }
  }

  try{
    await removeObject(item.storage_key);
  }catch(error){
    console.error('CBC R2 deletion failed; resource record retained',{id,error:error instanceof Error?error.message:'Unknown'});
    if(!item.deleting_at){
      const {error:restoreError}=await sb.from('resources')
        .update({published:item.published,deleting_at:null})
        .eq('id',id).eq('storage_key',item.storage_key).not('deleting_at','is',null);
      if(restoreError)console.error('CBC resource deletion rollback failed',{id,code:restoreError.code});
    }
    return {ok:false,status:503,error:'تعذر حذف الملف من التخزين. بقي سجل الملف؛ أعد المحاولة.'};
  }

  const {data:deleted,error:deleteError}=await sb.from('resources')
    .delete().eq('id',id).eq('storage_key',item.storage_key).select('id').maybeSingle();
  if(deleteError||!deleted){
    console.error('CBC resource record deletion failed after R2 removal; hidden record retained',{id,code:deleteError?.code,message:deleteError?.message});
    return {ok:false,status:409,error:'حُذف كائن R2 لكن تعذّر حذف السجل؛ بقي مخفيًا. أعد المحاولة أو راجع الإدارة.'};
  }
  return {ok:true};
}
