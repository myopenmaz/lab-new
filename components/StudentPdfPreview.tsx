'use client';

import dynamic from 'next/dynamic';
import {useState} from 'react';
import Icon from './Icon';

const ProtectedPdfViewer=dynamic(()=>import('./ProtectedPdfViewer'),{ssr:false,loading:()=>
  <div className="student-pdf-loading" role="status">جارٍ تجهيز قارئ PDF…</div>
});

export default function StudentPdfPreview({resourceId,title}:{resourceId:string;title:string}){
  const [opened,setOpened]=useState(false);
  return <section className="student-pdf-preview" aria-label="قراءة الملف">
    {!opened?<div className="student-pdf-entry"><div><span className="student-eyebrow">قراءة آمنة</span><h2>افتح الملف داخل مكتبة CBC</h2><p>تنقّل بين الصفحات، غيّر التكبير، وابحث داخل PDF دون رابط عام للملف.</p></div><button type="button" onClick={()=>setOpened(true)}><Icon name="book" size={19}/>قراءة PDF</button></div>:
      <ProtectedPdfViewer resourceId={resourceId} title={title} sourceUrl={`/api/student/resources/${resourceId}/pdf`}/>}
  </section>;
}
