'use client';import Icon from './Icon';
export default function LogoutButton({team=false}:{team?:boolean}){async function logout(){await fetch(team?'/api/auth/logout':'/api/student-auth/logout',{method:'POST'});location.href='/';}return <button className="logout-row" onClick={logout}><Icon name="logout"/><span>تسجيل الخروج</span></button>}
