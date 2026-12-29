'use client';
import {useEffect} from 'react';

export default function PresenceBeacon(){
  useEffect(()=>{
    let stopped=false;
    const ping=()=>{if(!stopped&&document.visibilityState!=='hidden')fetch('/api/presence',{method:'POST',cache:'no-store',keepalive:true}).catch(()=>{})};
    ping();
    const timer=window.setInterval(ping,60000);
    const onVisibility=()=>{if(document.visibilityState==='visible')ping()};
    document.addEventListener('visibilitychange',onVisibility);
    return()=>{stopped=true;window.clearInterval(timer);document.removeEventListener('visibilitychange',onVisibility)};
  },[]);
  return null;
}
