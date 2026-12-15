import React, { useEffect, useRef } from 'react';
import { X, ChevronLeft } from 'lucide-react';

// On small screens the studio toolbar can push the bottom row below the fold.
export function fitPhone(node){
  const phone=node?.closest('.phone');
  if(phone&&phone.getBoundingClientRect().bottom>window.innerHeight && phone.offsetHeight<=window.innerHeight){
    phone.scrollIntoView({block:'end',inline:'nearest'});
  }
}

// Each preview phone has its own sheet. Only the one that opened it takes focus.
export function Sheet({pane,title,close,back,opener,backLabel='Back',closeLabel='Close',children}){
  const drag=useRef(null);
  const outside=useRef(false);
  const sheet=useRef(null);
  function slide(e){
    if(drag.current===null)return;
    const dy=Math.max(0,e.clientY-drag.current.y);
    sheet.current.style.transform='translateY('+dy+'px)';
  }
  function release(e){
    if(drag.current!==null && e.type==='pointerup' && !e.defaultPrevented){
      const dy=e.clientY-drag.current.y;
      if(dy>80 && dy>1.3*Math.abs(e.clientX-drag.current.x)) close();
    }
    drag.current=null;
    sheet.current.style.transform='';
  }
  useEffect(()=>{
    const node=sheet.current;
    node.querySelector('.panel-body').scrollTop=0;
    const active=document.activeElement===document.body?opener.current:document.activeElement;
    if(node.closest('.trial')?.contains(active)) node.focus({preventScroll:true});
    fitPhone(node);
  },[pane]);
  return <div className="veil" onClick={e=>{if(outside.current && e.target===e.currentTarget)close()}}
    onPointerDown={e=>{outside.current=e.target===e.currentTarget}}>
    <section className={'position-panel '+pane} ref={sheet} tabIndex={-1} role="dialog" aria-label={title}>
      <div className="handle" onPointerDown={e=>{
        if(e.isPrimary&&e.button===0){drag.current={x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId)}
      }} onPointerMove={slide} onPointerUp={release} onPointerCancel={release}><i/></div>
      <div className="panel-title">
        {back&&<button className="icon" aria-label={backLabel} onClick={back}><ChevronLeft/></button>}
        <h3>{title}</h3>
        <button className="icon" aria-label={closeLabel} onClick={close}><X/></button>
      </div>
      <div className="panel-body">
        {children}
      </div>
    </section>
  </div>;
}
