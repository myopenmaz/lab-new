import {assertLabSupabaseUrl} from './lab-boundary';
import {createServerClient} from '@supabase/ssr';
import {cookies} from 'next/headers';
function required(name:string){const v=String(process.env[name]||'').trim();if(!v)throw new Error(`Missing ${name}`);return v;}
export async function createUserClient(){
  const store=await cookies();
  return createServerClient(assertLabSupabaseUrl(required('SUPABASE_URL')),required('SUPABASE_PUBLISHABLE_KEY'),{cookies:{getAll(){return store.getAll()},setAll(items){try{items.forEach(({name,value,options})=>{if(value){const {maxAge:_m,expires:_e,...sessionOnly}=options||{};store.set(name,value,sessionOnly)}else{store.set(name,value,options)}})}catch{}}}});
}
