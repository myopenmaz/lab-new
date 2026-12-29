'use client';
import {useEffect,useId,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import Icon from './Icon';

type Suggestion={type:'course'|'topic'|'material'|'creator';id:string;label:string;secondary?:string;href:string};

export default function SearchBox({compact=false,initialQuery=''}:{compact?:boolean,initialQuery?:string}){
  const [q,setQ]=useState(initialQuery);
  const [items,setItems]=useState<Suggestion[]>([]);
  const [open,setOpen]=useState(false);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState(false);
  const [highlight,setHighlight]=useState(-1);
  const router=useRouter();
  const seq=useRef(0);
  const suggestionId=useId();
  const container=useRef<HTMLDivElement>(null);

  useEffect(()=>{
    const value=q.trim();
    if(value.length<2){++seq.current;setItems([]);setOpen(false);setLoading(false);setError(false);setHighlight(-1);return}
    const id=++seq.current;
    setOpen(true);setLoading(true);setError(false);
    const timer=window.setTimeout(async()=>{
      try{
        const r=await fetch(`/api/search/suggestions?q=${encodeURIComponent(value)}`,{cache:'no-store'});
        if(!r.ok)throw new Error(`Search suggestions failed (${r.status})`);
        const j=await r.json();
        if(id!==seq.current)return;
        const next=Array.isArray(j.suggestions)?j.suggestions:[];
        setItems(next);
        setHighlight(-1);
        setOpen(true);
      }catch(err){
        if(id===seq.current){setItems([]);setError(true);console.error('CBC search suggestions failed',err)}
      }finally{
        if(id===seq.current)setLoading(false);
      }
    },180);
    return()=>window.clearTimeout(timer);
  },[q]);

  function go(e:React.FormEvent){
    e.preventDefault();
    const value=q.trim();
    setOpen(false);
    if(value)router.push(`/search?q=${encodeURIComponent(value)}`);
  }

  const label:Record<Suggestion['type'],string>={course:'مادة',topic:'فصل',material:'ملف',creator:'مساهم'};

  return <div ref={container} onBlurCapture={event=>{if(!container.current?.contains(event.relatedTarget as Node))setOpen(false)}} className={compact?'search-autocomplete compact':'search-autocomplete'}>
    <form className={compact?'search-box compact':'search-box'} onSubmit={go} role="search">
      <input
        value={q}
        onChange={e=>setQ(e.target.value)}
        onFocus={()=>q.trim().length>=2&&setOpen(true)}
        onKeyDown={e=>{
          if(e.key==='Escape'){setOpen(false);setHighlight(-1)}
          else if(e.key==='ArrowDown'&&items.length){e.preventDefault();setOpen(true);setHighlight(current=>(current+1)%items.length)}
          else if(e.key==='ArrowUp'&&items.length){e.preventDefault();setOpen(true);setHighlight(current=>current<=0?items.length-1:current-1)}
          else if(e.key==='Enter'&&open&&highlight>=0&&items[highlight]){e.preventDefault();setOpen(false);router.push(items[highlight].href)}
        }}
        placeholder="ابحث عن مادة أو فصل أو ملف..."
        aria-label="بحث في المكتبة"
        autoComplete="off"
        aria-expanded={open}
        aria-controls={suggestionId}
        aria-activedescendant={open&&highlight>=0?`${suggestionId}-${highlight}`:undefined}
      />
      <button aria-label="بحث"><Icon name="search"/></button>
    </form>
    {open&&<div className="search-suggestions" id={suggestionId} role="listbox">
      {loading&&<p className="search-suggestion-state">جارٍ البحث...</p>}
      {!loading&&items.map((x,index)=><button
        type="button"
        role="option"
        id={`${suggestionId}-${index}`}
        aria-selected={highlight===index}
        key={`${x.type}-${x.id}`}
        onMouseDown={e=>e.preventDefault()}
        onClick={()=>{setOpen(false);router.push(x.href)}}
      >
        <span className="search-suggestion-type">{label[x.type]}</span>
        <span className="search-suggestion-copy"><b>{x.label}</b>{x.secondary&&<small>{x.secondary}</small>}</span>
        <Icon name="chevron" size={16}/>
      </button>)}
      {!loading&&error&&<p role="alert" className="search-suggestion-state">تعذّر تحميل الاقتراحات. جرّب البحث الكامل.</p>}
      {!loading&&!error&&items.length>0&&!items.some(x=>x.label.toLocaleLowerCase().includes(q.trim().toLocaleLowerCase()))&&<p className="search-suggestion-state">ربما قصدت إحدى النتائج التالية:</p>}
      {!loading&&!error&&!items.length&&<p className="search-suggestion-state">لا توجد اقتراحات. جرّب تهجئة أخرى أو اعرض النتائج الكاملة.</p>}
      {!loading&&<button type="button" className="search-suggestions-all" onMouseDown={e=>e.preventDefault()} onClick={()=>{setOpen(false);router.push(`/search?q=${encodeURIComponent(q.trim())}`)}}>عرض جميع النتائج ←</button>}
    </div>}
  </div>;
}
