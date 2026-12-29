import {assertLabSupabaseUrl} from './lab-boundary';
import { createClient } from '@supabase/supabase-js';
function required(name:string){const v=String(process.env[name]||'').trim();if(!v)throw new Error(`Missing ${name}`);return v;}
export const supabaseAdmin = () => createClient(assertLabSupabaseUrl(required('SUPABASE_URL')),required('SUPABASE_SECRET_KEY'),{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
