import StudentHeader from './StudentHeader';
import BottomNav from './BottomNav';
import HelpTour from './HelpTour';
import StudentNavigation from './StudentNavigation';
import './student-v2.css';

export default function StudentFrame({student,unread=0,active,title,children}:{student:any,unread?:number,active:string,title?:string,children:React.ReactNode}){
  return <div className="student-app student-v2" dir="rtl">
    <a className="student-skip-link" href="#student-content">الانتقال إلى المحتوى</a>
    <aside className="student-v2-sidebar"><StudentNavigation active={active}/></aside>
    <div className="student-v2-workspace">
      <StudentHeader student={student} unread={unread} title={title} active={active}/>
      <main className="student-main" id="student-content">{children}</main>
    </div>
    <BottomNav active={active}/>
    <HelpTour studentId={String(student?.id||'student')}/>
  </div>;
}
