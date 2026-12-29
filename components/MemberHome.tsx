import Link from 'next/link';
import Image from 'next/image';
import Icon from './Icon';
import TeamMaterialRow from './TeamMaterialRow';
import {ROLE_LABELS} from '../lib/roles';
import type {TeamMaterial} from './TeamMaterialRow';
import './team-member-home.css';

type Material=TeamMaterial&{uploaded_by_member_id?:string|null;courses?:{name:string}|null;archived_at?:string|null};
type Video={id:string;title:string;contributor_member_id?:string|null;created_at:string;archived_at?:string|null};
export default function MemberHome({member,resources,videos}:{member:any;resources:Material[];videos:Video[]}){
 const mine=resources.filter(item=>item.uploaded_by_member_id===member.id&&!item.archived_at);
 const myVideos=videos.filter(item=>item.contributor_member_id===member.id&&!item.archived_at);
 const downloads=mine.reduce((count,item)=>count+Number(item.download_count||0),0);
 const recent=[...mine.map(item=>({id:item.id,label:item.original_filename,kind:'رفع ملف',created_at:item.created_at})),
  ...myVideos.map(item=>({id:item.id,label:item.title,kind:'إضافة فيديو',created_at:item.created_at}))]
  .sort((a,b)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime()).slice(0,5);
 return <div className="team-member-home">
  <section className="team-member-hero">
   <div><span className="team-eyebrow">Code Blue Crew · مساحة الفريق</span><h1>مرحبًا، {member.display_name||member.username}</h1><p>مساهماتك تساعد زملاءك على الدراسة والوصول إلى المعرفة التمريضية.</p>
    <div className="team-member-hero-actions"><Link href="/admin?tab=upload" className="team-action-primary"><Icon name="download" size={18}/> رفع ملف PDF</Link><Link href="/admin?tab=videos" className="team-action-secondary"><Icon name="play" size={18}/> إضافة فيديو</Link></div>
   </div><div className="team-member-hero-mark"><Image src="/code-blue-logo.jpg" alt="Code Blue Crew Nursing Team" width={155} height={155}/></div>
  </section>
  <div className="team-member-stats" aria-label="إحصائياتي">
   <article><Icon name="file" size={23}/><span><strong>{mine.length}</strong><small>ملفات رفعتها</small></span></article>
   <article><Icon name="play" size={23}/><span><strong>{myVideos.length}</strong><small>فيديوهات ساهمت بها</small></span></article>
   <article><Icon name="download" size={23}/><span><strong>{downloads}</strong><small>تنزيلات ملفاتي</small></span></article>
   <article><Icon name="user" size={23}/><span><strong>{ROLE_LABELS[member.role]||member.role}</strong><small>دوري في الفريق</small></span></article>
  </div>
  <section className="team-home-quick"><h2>وصول سريع</h2><div>
   <Link href="/admin?tab=upload"><Icon name="download"/><span><b>رفع ملف</b><small>أضف مادة دراسية جديدة</small></span><Icon name="chevron" size={16}/></Link>
   <Link href="/admin?tab=multi-upload"><Icon name="file"/><span><b>رفع عدة ملفات</b><small>أكمل بياناتها قبل النشر</small></span><Icon name="chevron" size={16}/></Link>
   <Link href="/team/materials"><Icon name="book"/><span><b>مكتبة الفريق</b><small>راجع ملفات CBC المنشورة</small></span><Icon name="chevron" size={16}/></Link>
   <Link href="/admin?tab=videos"><Icon name="play"/><span><b>مقاطع YouTube</b><small>شارك محتوى تعليميًا</small></span><Icon name="chevron" size={16}/></Link>
  </div></section>
  <div className="team-home-columns">
   <section className="team-home-panel team-home-materials"><header><div><h2>أحدث ملفاتي</h2><p>ملفات رفعتها بنفسك إلى مكتبة CBC</p></div><Link href="/admin?tab=mine">عرض الكل</Link></header>
    {mine.length?<div className="team-material-rows">{mine.slice().sort((a,b)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime()).slice(0,5).map(item=><TeamMaterialRow key={item.id} item={{...item,course_name:item.courses?.name||''}}/>)}</div>:<div className="team-home-empty"><Icon name="file" size={28}/><b>لم ترفع ملفات بعد</b><p>ابدأ بملف PDF، وستظهر مساهماتك هنا.</p><Link href="/admin?tab=upload">رفع أول ملف</Link></div>}
   </section>
   <aside className="team-home-panel team-home-activity"><header><div><h2>نشاط مساهماتي</h2><p>آخر الملفات والفيديوهات التي أضفتها</p></div></header>
    {recent.length?<ol>{recent.map(item=><li key={item.kind+item.id}><span><Icon name={item.kind==='رفع ملف'?'file':'play'} size={18}/></span><div><b>{item.kind}</b><small>{item.label}</small><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleDateString('ar-JO')}</time></div></li>)}</ol>:<p className="team-home-muted">سيظهر نشاطك هنا بعد أول مساهمة.</p>}
   </aside>
  </div>
 </div>;
}
