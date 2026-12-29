import Link from 'next/link';
import Image from 'next/image';
import Icon from './Icon';

const sections=[
  {label:'المكتبة الأكاديمية',items:[
    {href:'/library',icon:'home',label:'الرئيسية'},
    {href:'/courses',icon:'book',label:'المساقات'},
    {href:'/search',icon:'search',label:'البحث في الملفات'}
  ]},
  {label:'مساحتي',items:[
    {href:'/my-library',icon:'bookmark',label:'مكتبتي'},
    {href:'/my-library?tab=saved',icon:'file',label:'الملفات المحفوظة'},
    {href:'/my-library?tab=notifications',icon:'bell',label:'الإشعارات'}
  ]},
  {label:'المزيد',items:[
    {href:'/training',icon:'cap',label:'الدورات التدريبية'},
    {href:'/account',icon:'user',label:'حسابي'}
  ]}
];

export default function StudentNavigation({active,compact=false}:{active:string;compact?:boolean}){
  return <div className={compact?'student-nav-content compact':'student-nav-content'}>
    {!compact&&<Link href="/library" className="student-nav-brand" aria-label="Code Blue Crew، الرئيسية">
      <Image src="/code-blue-logo.jpg" alt="شعار Code Blue Crew" width={72} height={72}/>
      <span><b>Code Blue Crew</b><small>مكتبة التمريض الأكاديمية</small></span>
    </Link>}
    {sections.map(section=><nav key={section.label} className="student-nav-group" aria-label={section.label}>
      <span className="student-nav-label">{section.label}</span>
      {section.items.map(item=><Link key={item.href} href={item.href} className={active===item.href?'is-active':''} aria-current={active===item.href?'page':undefined}>
        <Icon name={item.icon} size={19}/><span>{item.label}</span>
      </Link>)}
    </nav>)}
    {!compact&&<div className="student-nav-note">شارك المعرفة، وواصل التعلّم.<small>CODE BLUE CREW · NURSING TEAM</small></div>}
  </div>;
}
