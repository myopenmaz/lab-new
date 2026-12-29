import Link from 'next/link';
import Icon from './Icon';
import {RESOURCE_TYPE_LABELS} from '../lib/constants';
import './team-material-row.css';

export type TeamMaterial={
 id:string;original_filename:string;course_id?:string;chapter?:string|null;type:string;
 contributor_name?:string|null;created_at:string;download_count?:number|null;
 file_size_bytes?:number|null;published?:boolean;
 course_name?:string;uploader_name?:string;
};

export default function TeamMaterialRow({item}:{item:TeamMaterial}){
 const canOpen=item.published!==false;
 return <article className="team-material-row">
  <span className="team-material-row-icon"><Icon name="file" size={21}/></span>
  <div className="team-material-row-title">
   {canOpen?<Link href={`/team/materials/${item.id}`}>{item.original_filename}</Link>:<b>{item.original_filename}</b>}
   <small>{item.course_name||'مادة غير محددة'} · {item.chapter||'دون فصل'}</small>
   {item.uploader_name&&<small>رفعه: {item.uploader_name}{item.file_size_bytes?` · ${(item.file_size_bytes/1024/1024).toFixed(1)} MB`:''}</small>}
  </div>
  <span className="team-material-row-type">{RESOURCE_TYPE_LABELS[item.type]||item.type}</span>
  <span className="team-material-row-detail">{item.contributor_name||'مساهم غير محدد'}</span>
  <span className="team-material-row-detail">{new Date(item.created_at).toLocaleDateString('ar-JO')}</span>
  <span className="team-material-row-actions">
   {canOpen?<><Link aria-label={`معاينة ${item.original_filename}`} title="معاينة" href={`/team/materials/${item.id}`}><Icon name="book" size={18}/></Link><a aria-label={`تنزيل ${item.original_filename}`} title="تنزيل" href={`/api/resources/${item.id}/download`} download><Icon name="download" size={18}/></a></>:<small>غير منشور</small>}
  </span>
 </article>;
}
