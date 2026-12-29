import { supabaseAdmin } from './supabase';
export const defaultSiteSettings={
  site_name:'Code Blue Library', hero_title:'كل ملفاتك الدراسية في مكان واحد',
  hero_subtitle:'ملخصات، تفريغات، أسئلة، شرائح، ملاحظات ومراجع مرتبة حسب المادة.',
  instagram_url:'',facebook_url:'',youtube_url:'',telegram_url:'',whatsapp_url:'',
  maintenance_mode:false,maintenance_title:'المكتبة تحت الصيانة',maintenance_message:'نعمل على تحسين التجربة. نعود قريبًا.'
};
export async function getSiteSettings(){
  try{
    const {data}=await supabaseAdmin().from('app_settings').select('key,value').like('key','site:%');
    const out:any={...defaultSiteSettings};
    for(const row of data||[]){const k=String(row.key).replace(/^site:/,''); if(k in out) out[k]=k==='maintenance_mode'?row.value==='true':row.value;}
    return out;
  }catch{return {...defaultSiteSettings}}
}
