'use client';
import {useState} from 'react';
import styles from './MyCourseToggle.module.css';

export default function MyCourseToggle({courseId,initial}:{courseId:string,initial:boolean}){
  const [added,setAdded]=useState(initial);
  const [busy,setBusy]=useState(false);
  async function toggle(){
    setBusy(true);
    try{
      const r=await fetch(`/api/student/courses/${courseId}/follow`,{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:added?'unfollow':'follow'})
      });
      if(r.ok)setAdded(!added);
    }finally{setBusy(false)}
  }
  return <button type="button" onClick={toggle} disabled={busy} aria-pressed={added} className={`${styles.button} ${added?styles.added:''}`}>
    {busy?'...':added?'✓ In My Courses':'+ Add to My Courses'}
  </button>
}
