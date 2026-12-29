import Link from 'next/link';
import Image from 'next/image';
import Icon from './Icon';
import HelpTourButton from './HelpTourButton';
import StudentNavigation from './StudentNavigation';
import SearchBox from './SearchBox';

export default function StudentHeader({student,unread=0,title,active}:{student:any,unread?:number,title?:string,active:string}){
  const initials=String(student?.name||student?.email||'CB').split(/\s+/).slice(0,2).map((x:string)=>x[0]).join('').toUpperCase();
  return <header className="student-header"><div className="student-header-row">
    <details className="student-mobile-menu"><summary aria-label="فتح قائمة التنقل"><Icon name="menu" size={22}/></summary><div className="student-mobile-menu-panel"><StudentNavigation active={active} compact/></div></details>
    <Link className="brand-mini" href="/library"><Image src="/code-blue-logo.jpg" alt="شعار CBC، الرئيسية" width={46} height={46}/></Link>
    {active!=='/search'&&<div className="student-top-search"><SearchBox compact/></div>}
    {title&&<span className="student-header-title">{title}</span>}
    <div className="header-actions">
      <HelpTourButton/>
      <Link className="icon-button notify" href="/my-library?tab=notifications" aria-label="الإشعارات"><Icon name="bell"/>{unread>0&&<b>{unread>99?'99+':unread}</b>}</Link>
      <Link className="avatar" href="/account" aria-label="الحساب">{student?.avatar_url?<img src={student.avatar_url} alt=""/>:<span>{initials}</span>}</Link>
    </div>
  </div></header>;
}
