export default function SocialIcon({name,size=19}:{name:'instagram'|'facebook'|'youtube'|'telegram'|'whatsapp',size?:number}){
  const common={width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.9,strokeLinecap:'round' as const,strokeLinejoin:'round' as const,'aria-hidden':true};
  if(name==='instagram') return <svg {...common}><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.4" cy="6.6" r="1" fill="currentColor" stroke="none"/></svg>;
  if(name==='facebook') return <svg {...common}><path d="M14 8h4V3h-4c-4 0-6 2.5-6 6v3H5v5h3v4h5v-4h4l1-5h-5V9c0-.7.3-1 1-1Z" fill="currentColor" stroke="none"/></svg>;
  if(name==='youtube') return <svg {...common}><path d="M21 12c0 3.7-.4 5.7-1.3 6.6-.9.9-3.1 1.4-7.7 1.4s-6.8-.5-7.7-1.4C3.4 17.7 3 15.7 3 12s.4-5.7 1.3-6.6C5.2 4.5 7.4 4 12 4s6.8.5 7.7 1.4C20.6 6.3 21 8.3 21 12Z"/><path d="m10 9 5 3-5 3Z" fill="currentColor" stroke="none"/></svg>;
  if(name==='telegram') return <svg {...common}><path d="m21 4-3.1 16-5.6-4.2-3.2 3 .7-5.4L19 6.2 7.5 12.3 3 10.8Z"/></svg>;
  return <svg {...common}><path d="M20.4 11.8a8.4 8.4 0 0 1-12.5 7.3L3 20.5l1.3-4.7A8.4 8.4 0 1 1 20.4 11.8Z"/><path d="M8.1 7.7c.3-.7.6-.7 1-.7h.5c.2 0 .4.1.5.4l.9 2.1c.1.3 0 .5-.2.8l-.7.8c-.2.2-.1.5 0 .7.7 1.4 1.8 2.5 3.3 3.2.2.1.5.2.7 0l.9-1.1c.2-.3.5-.3.8-.2l2 .9c.3.1.4.4.4.6 0 .5-.2 1.5-1 2.1-.8.6-1.8.9-3 .6-2.2-.5-4.3-1.8-5.9-3.7-1.4-1.7-2.2-3.5-2.2-5 0-.7.2-1.1.5-1.5Z"/></svg>;
}
