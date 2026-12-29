import Link from 'next/link';
import Icon from './Icon';
import {RESOURCE_TYPE_LABELS} from '../lib/constants';

export default function ResourceCard({r,showCourse=false,searchTracking=false}:{r:any,showCourse?:boolean,searchTracking?:boolean}){
  const rating=Number(r.average_rating||0);
  return <div className="resource-list-card">
    <div className="resource-file-icon"><span>{String(r.type||'').includes('previous')||r.type==='suggested'?'Q':'PDF'}</span></div>
    <div className="resource-info">
      {searchTracking?<a className="resource-title-link" href={`/api/search/visit?type=material&id=${r.id}`}><b>{r.original_filename||'ملف دراسي'}</b></a>:<Link className="resource-title-link" href={`/resource/${r.id}`}><b>{r.original_filename||'ملف دراسي'}</b></Link>}
      <span>{RESOURCE_TYPE_LABELS[r.type]||r.type}{showCourse&&(Array.isArray(r.courses)?r.courses[0]?.name:r.courses?.name)?` · ${Array.isArray(r.courses)?r.courses[0].name:r.courses.name}`:''}{r.chapter?` · ${r.chapter}`:''}</span>
      <small>{r.contributor_member_id?<Link href={`/contributor/${r.contributor_member_id}`}>{r.contributor_name||'المساهم'}</Link>:r.contributor_name||null}{r.created_at?` · ${new Date(r.created_at).toLocaleDateString('ar-JO')}`:''}</small>
      {r.recommendation_reason&&<small className="recommendation-reason">✦ {r.recommendation_reason}</small>}
      {rating>0&&<em>★ {rating.toFixed(1)} <small>({r.rating_count||0})</small></em>}
    </div>
    <a className="round-download direct-download" href={`/api/resources/${r.id}/download`} download aria-label={`تنزيل ${r.original_filename||'الملف'}`} title="تنزيل مباشر">
      <Icon name="download" size={19}/>
    </a>
  </div>;
}
