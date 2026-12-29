'use client';

import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import type {PDFDocumentProxy,RenderTask} from 'pdfjs-dist';
import Icon from './Icon';
import './team-pdf-viewer.css';

type Fit='width'|'page'|'custom';
const minZoom=.5,maxZoom=3.5;

export default function ProtectedPdfViewer({resourceId,title,sourceUrl}:{resourceId:string;title:string;sourceUrl:string}){
 const [pdfDocument,setDocument]=useState<PDFDocumentProxy|null>(null);
 const [page,setPage]=useState(1);
 const [pageDraft,setPageDraft]=useState('1');
 const [fit,setFit]=useState<Fit>('width');
 const [zoom,setZoom]=useState(1);
 const [size,setSize]=useState({width:0,height:0});
 const [progress,setProgress]=useState<number|null>(null);
 const [loading,setLoading]=useState(true);
 const [rendering,setRendering]=useState(false);
 const [error,setError]=useState('');
 const [attempt,setAttempt]=useState(0);
 const [search,setSearch]=useState('');
 const [hits,setHits]=useState<number[]>([]);
 const [hitIndex,setHitIndex]=useState(0);
 const [searching,setSearching]=useState(false);
 const [searched,setSearched]=useState(false);
 const [fullscreen,setFullscreen]=useState(false);
 const root=useRef<HTMLDivElement>(null),stage=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null);
 const searchGeneration=useRef(0);
 const goPage=useCallback((next:number)=>{if(!pdfDocument)return;setPage(Math.max(1,Math.min(pdfDocument.numPages,next)));},[pdfDocument]);

 useEffect(()=>{
  const element=stage.current;if(!element)return;
  const observer=new ResizeObserver(()=>setSize({width:element.clientWidth,height:element.clientHeight}));
  observer.observe(element);return()=>observer.disconnect();
 },[]);
 useEffect(()=>{setPageDraft(String(page));if(stage.current)stage.current.scrollTop=0;},[page]);
 useEffect(()=>{
  const handler=()=>setFullscreen(document.fullscreenElement===root.current);
  document.addEventListener('fullscreenchange',handler);
  return()=>document.removeEventListener('fullscreenchange',handler);
 },[]);
 useEffect(()=>{
  let active=true;let task:import('pdfjs-dist').PDFDocumentLoadingTask|null=null;
  setDocument(null);setPage(1);setHits([]);setSearched(false);setError('');setLoading(true);setProgress(null);
  (async()=>{
   try{
    const pdfjs=await import('pdfjs-dist');
    // Both Next and Vite emit this same-origin worker asset during their production builds.
    pdfjs.GlobalWorkerOptions.workerSrc=new URL('pdfjs-dist/build/pdf.worker.min.mjs',import.meta.url).toString();
    if(!active)return;
    task=pdfjs.getDocument({url:sourceUrl,withCredentials:true,rangeChunkSize:524288,disableStream:true,disableAutoFetch:true});
    task.onProgress=({loaded,total})=>{if(active&&total)setProgress(Math.round(100*loaded/total));};
    const pdf=await task.promise;
    if(!active)return;
    setDocument(pdf);setLoading(false);
   }catch(cause){
    if(!active)return;
    console.error('CBC private PDF viewer load failed',{resourceId,message:cause instanceof Error?cause.message:'Unknown'});
    setError('تعذّر عرض ملف PDF. أعد المحاولة أو نزّل الملف لقراءته.');setLoading(false);
   }
  })();
  return()=>{active=false;searchGeneration.current++;task?.destroy().catch(()=>{});};
 },[resourceId,sourceUrl,attempt]);
 useEffect(()=>{
  if(!pdfDocument||!canvas.current||!stage.current||!size.width)return;
  let active=true;let render:RenderTask|null=null;
  const element=canvas.current;
  (async()=>{
   try{
    setRendering(true);
    const pdfPage=await pdfDocument.getPage(page);if(!active)return;
    const base=pdfPage.getViewport({scale:1});
    const width=Math.max(1,size.width-32),height=Math.max(1,size.height-32);
    const scale=fit==='width'?width/base.width:fit==='page'?Math.min(width/base.width,height/base.height):zoom;
    const viewport=pdfPage.getViewport({scale});
    const ratio=Math.max(.25,Math.min(window.devicePixelRatio||1,2,4096/viewport.width,4096/viewport.height));
    element.width=Math.max(1,Math.floor(viewport.width*ratio));
    element.height=Math.max(1,Math.floor(viewport.height*ratio));
    element.style.width=`${viewport.width}px`;element.style.height=`${viewport.height}px`;
    const context=element.getContext('2d');if(!context)throw new Error('Canvas unavailable');
    render=pdfPage.render({canvas:element,canvasContext:context,viewport,transform:ratio!==1?[ratio,0,0,ratio,0,0]:undefined});
    await render.promise;if(active)setRendering(false);
   }catch(cause){
    if(!active||cause instanceof Error&&cause.name==='RenderingCancelledException')return;
    console.error('CBC PDF page rendering failed',{resourceId,page,message:cause instanceof Error?cause.message:'Unknown'});
    setError('تعذّر عرض الصفحة. أعد المحاولة.');setRendering(false);
   }
  })();
  return()=>{active=false;render?.cancel();};
 },[pdfDocument,page,fit,zoom,size.width,size.height,resourceId]);
 async function find(event:FormEvent<HTMLFormElement>){
  event.preventDefault();const query=search.trim().toLocaleLowerCase();const generation=++searchGeneration.current;
  setHits([]);setHitIndex(0);setSearched(false);
  if(!query||!pdfDocument)return;
  setSearching(true);
  try{
   const found:number[]=[];
   for(let index=1;index<=pdfDocument.numPages;index++){
    if(searchGeneration.current!==generation)return;
    const pdfPage=await pdfDocument.getPage(index);
    const content=await pdfPage.getTextContent();
    const text=content.items.map(item=>'str' in item?item.str:'').join(' ').toLocaleLowerCase();
    if(text.includes(query))found.push(index);
   }
   if(searchGeneration.current!==generation)return;
   setHits(found);setSearched(true);if(found.length)goPage(found[0]);
  }catch(cause){if(searchGeneration.current===generation){console.error('CBC PDF text search failed',{resourceId,message:cause instanceof Error?cause.message:'Unknown'});setError('تعذّر البحث داخل الملف. أعد المحاولة.');}}
  finally{if(searchGeneration.current===generation)setSearching(false);}
 }
 function navigateHit(direction:number){if(!hits.length)return;const next=(hitIndex+direction+hits.length)%hits.length;setHitIndex(next);goPage(hits[next]);}
 function changeZoom(direction:number){setZoom(value=>Math.max(minZoom,Math.min(maxZoom,Number((fit==='custom'?value+direction:1+direction).toFixed(2)))));setFit('custom');}
 async function toggleFullscreen(){if(!root.current)return;try{if(document.fullscreenElement)await document.exitFullscreen();else await root.current.requestFullscreen();}catch{setError('ملء الشاشة غير متاح في هذا المتصفح.');}}
 return <div className="team-pdf-viewer" dir="rtl" ref={root} aria-label={`معاينة ${title}`}>
  <div className="team-pdf-toolbar" aria-label="أدوات قراءة PDF">
   <div className="team-pdf-pages"><button type="button" onClick={()=>goPage(page-1)} disabled={!pdfDocument||page===1} aria-label="الصفحة السابقة">‹</button><label><span className="visually-hidden">رقم الصفحة</span><input type="number" min="1" max={pdfDocument?.numPages||1} value={pageDraft} onChange={event=>setPageDraft(event.target.value)} onBlur={()=>{goPage(Number(pageDraft)||page);setPageDraft(String(Math.max(1,Math.min(pdfDocument?.numPages||1,Number(pageDraft)||page))));}} onKeyDown={event=>{if(event.key==='Enter')event.currentTarget.blur();}}/></label><span>من {pdfDocument?.numPages||'—'}</span><button type="button" onClick={()=>goPage(page+1)} disabled={!pdfDocument||page===pdfDocument.numPages} aria-label="الصفحة التالية">›</button></div>
   <div className="team-pdf-zoom"><button type="button" onClick={()=>changeZoom(-.25)} disabled={!pdfDocument} aria-label="تصغير">−</button><button type="button" className={fit==='width'?'selected':''} onClick={()=>setFit('width')} disabled={!pdfDocument}>عرض الصفحة</button><button type="button" className={fit==='page'?'selected':''} onClick={()=>setFit('page')} disabled={!pdfDocument}>كامل الصفحة</button><button type="button" onClick={()=>changeZoom(.25)} disabled={!pdfDocument} aria-label="تكبير">+</button></div>
   <div className="team-pdf-toolbar-end"><button type="button" onClick={toggleFullscreen} aria-label={fullscreen?'الخروج من ملء الشاشة':'ملء الشاشة'} title="ملء الشاشة">⛶</button><a href={`/api/resources/${resourceId}/download`} download aria-label="تنزيل PDF" title="تنزيل"><Icon name="download" size={18}/></a></div>
  </div>
  <form className="team-pdf-search" onSubmit={find} role="search"><Icon name="search" size={18}/><input type="search" value={search} onChange={event=>{setSearch(event.target.value);searchGeneration.current++;setSearching(false);setSearched(false);setHits([]);}} placeholder="ابحث داخل PDF" aria-label="البحث داخل PDF" disabled={!pdfDocument}/><button type="submit" disabled={!pdfDocument||searching}>بحث</button>{searching&&<span role="status">جارٍ البحث…</span>}{searched&&!searching&&<span role="status">{hits.length?`${hitIndex+1} من ${hits.length} صفحات`:'لا توجد نتائج'}</span>}{hits.length>1&&<><button type="button" onClick={()=>navigateHit(-1)} aria-label="نتيجة البحث السابقة">‹</button><button type="button" onClick={()=>navigateHit(1)} aria-label="نتيجة البحث التالية">›</button></>}</form>
  <div className="team-pdf-stage" ref={stage} dir="ltr">
   {loading&&<div className="team-pdf-viewer-status" dir="rtl" role="status"><span className="team-pdf-viewer-spinner" aria-hidden="true"/><b>جارٍ تحميل PDF المحمي…</b>{progress!==null&&<small>{progress}%</small>}</div>}
   {error&&<div className="team-pdf-viewer-status" dir="rtl" role="alert"><b>{error}</b><button type="button" onClick={()=>setAttempt(value=>value+1)}>إعادة المحاولة</button></div>}
   <canvas ref={canvas} aria-label={`الصفحة ${page} من ${pdfDocument?.numPages||0}`} style={{display:pdfDocument&&!error?'block':'none',opacity:rendering?.55:1}}/>
  </div>
 </div>;
}
