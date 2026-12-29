import Link from 'next/link';import Icon from './Icon';
const items=[['/library','home','الرئيسية'],['/courses','book','المساقات'],['/search','search','البحث'],['/my-library','bookmark','مكتبتي'],['/account','user','الحساب']];
export default function BottomNav({active}:{active:string}){return <nav className="bottom-nav" aria-label="التنقل الرئيسي على الهاتف">{items.map(([href,icon,label])=><Link key={href} href={href} className={active===href?'active':''} aria-current={active===href?'page':undefined}><Icon name={icon} size={21}/><span>{label}</span></Link>)}</nav>}
