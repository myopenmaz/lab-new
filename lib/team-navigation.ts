import {permissionsForRole} from './roles';

export type TeamNavItem={
  key:string;
  label:string;
  icon:string;
  href:string;
  group:'workspace'|'library'|'management';
};

const items:(TeamNavItem&{permission?:string;primaryOnly?:boolean})[]=[
  {key:'dashboard',label:'الرئيسية',icon:'home',href:'/admin?tab=dashboard',group:'workspace'},
  {key:'mine',label:'ملفاتي',icon:'file',href:'/admin?tab=mine',group:'workspace'},
  {key:'upload',label:'رفع ملف',icon:'download',href:'/admin?tab=upload',group:'workspace',permission:'add_resources'},
  {key:'videos',label:'مقاطع YouTube',icon:'play',href:'/admin?tab=videos',group:'workspace',permission:'add_videos'},
  {key:'team-materials',label:'مكتبة ملفات الفريق',icon:'book',href:'/team/materials',group:'library'},
  {key:'content',label:'إدارة الملفات',icon:'grid',href:'/admin?tab=content',group:'management',permission:'edit_resources'},
  {key:'multi-upload',label:'رفع متعدد',icon:'download',href:'/admin?tab=multi-upload',group:'workspace',permission:'add_resources'},
  {key:'courses',label:'إدارة المواد',icon:'book',href:'/admin?tab=courses',group:'management',permission:'manage_courses'},
  {key:'topics',label:'الفصول',icon:'grid',href:'/admin?tab=topics',group:'management',permission:'manage_topics'},
  {key:'members',label:'أعضاء الفريق',icon:'user',href:'/admin?tab=members',group:'management',permission:'manage_users'},
  {key:'stats',label:'إحصائيات الأعضاء',icon:'star',href:'/admin?tab=stats',group:'management',permission:'view_team_activity'},
  {key:'teamlog',label:'نشاط الفريق',icon:'clock',href:'/admin?tab=teamlog',group:'management',permission:'view_team_activity'},
  {key:'students',label:'الطلاب',icon:'user',href:'/admin?tab=students',group:'management',permission:'manage_students'},
  {key:'studentlog',label:'نشاط الطلاب',icon:'clock',href:'/admin?tab=studentlog',group:'management',permission:'view_student_activity'},
  {key:'comments',label:'التعليقات',icon:'comment',href:'/admin?tab=comments',group:'management',permission:'moderate_comments'},
  {key:'reports',label:'بلاغات المشكلات',icon:'comment',href:'/team/reports',group:'management',permission:'moderate_comments'},
  {key:'insights',label:'مؤشرات البحث',icon:'search',href:'/team/search-insights',group:'management',permission:'view_student_activity'},
  {key:'training',label:'الدورات',icon:'cap',href:'/admin?tab=training',group:'management',permission:'manage_training'},
  {key:'archive',label:'المحتوى السابق',icon:'trash',href:'/admin?tab=archive',group:'management',permission:'delete_resources'},
  {key:'settings',label:'إعدادات الموقع',icon:'settings',href:'/admin?tab=settings',group:'management',primaryOnly:true}
];

export function teamNavigation(role:string):TeamNavItem[]{
  const permissions=permissionsForRole(role);
  return items.filter(item=>(!item.primaryOnly||role==='primary_admin')&&(!item.permission||permissions[item.permission])).map(({permission:_,primaryOnly:__,...item})=>item);
}
