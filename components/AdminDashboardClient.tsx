'use client';

import dynamic from 'next/dynamic';
import type {ComponentProps} from 'react';
import type AdminDashboard from './AdminDashboard';

const Dashboard=dynamic(()=>import('./AdminDashboard'),{
 ssr:false,
 loading:()=> <p role="status" dir="rtl">جارٍ تحميل مساحة الفريق…</p>
});

export default function AdminDashboardClient(props:ComponentProps<typeof AdminDashboard>){
 return <><noscript>تتطلب مساحة الفريق تفعيل JavaScript.</noscript><Dashboard {...props}/></>;
}
