import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Chess, SQUARES } from 'chess.js';
import { ArrowUp, Check, ChevronDown, ChevronLeft, ChevronRight, Play, Plus, X } from 'lucide-react';
import { Board } from './Diagram.jsx';
import { PieceButton } from './Setup.jsx';

function Reply({text,line,open,t}){
  const [before,after]=text.split('{line}');
  const bold=value=>value.split('**').map((part,i)=>i%2?<strong key={i}>{part}</strong>:part);
  return <p className="advice">{bold(before)}{after!==undefined&&<>
    <button className="variation-link" onClick={open} aria-label={t('Explore variation')+': '+line} title={t('Explore variation')}>
      <Play aria-hidden="true"/><span>{line}</span>
    </button>{bold(after)}
  </>}</p>;
}

export function Chat({sample,medium,color,open,lib}){
  const {t}=lib;
  const {messages=[],draft=''}=sample;
  const timeline=useRef(null);
  const line=sample.frames.slice(1).map(f=>f.label).join(' ');
  useLayoutEffect(()=>{
    const node=timeline.current;
    node.scrollTop=node.scrollHeight;
  },[messages.length]);
  function send(event){
    event.preventDefault();
    if(!draft.trim())return;
    // Keep demo messages per position. No requests leave the local study.
    lib.update({...sample,draft:'',messages:[...messages,draft.trim()]});
  }
  return <>
    <Board {...{medium,color,sample}} open={()=>open(false)} openLabel={t('Explore starting position')}/>
    <div className="chat-text" ref={timeline}>
      {sample.question&&<>
        <div className="bubble">{sample.question}</div>
        <Reply text={sample.answer} line={line} open={()=>open(true)} t={t}/>
      </>}
      {messages.map((message,index)=><React.Fragment key={index}>
        <div className="bubble">{message}</div>
        {index===0&&sample.followUp?
          <Reply text={sample.followUp} line={line} open={()=>open(true)} t={t}/>:
          <p className="demo-message">Local preview · No live replies</p>}
      </React.Fragment>)}
    </div>
    <form className="composer" onSubmit={send}>
      <textarea rows={1} maxLength={20000} aria-label={t('Message')} placeholder={t('Ask about this position')}
        value={draft} onChange={event=>lib.update({...sample,draft:event.target.value})}/>
      <button className="icon" aria-label={t('Send message')} disabled={!draft.trim()} onPointerDown={e=>e.preventDefault()}><ArrowUp/></button>
    </form>
  </>;
}

const clearSelection={from:null,promotion:null};
// Chat uses compact notation. Each navigation button includes its move number.
function moveLabel(frames,index){
  const {label}=frames[index];
  if(/^\d+\./.test(label))return label;
  const fields=frames[index-1].fen.split(' ');
  return fields[5]+(fields[1]==='w'?'. ':'... ')+label;
}

function lineEntry(frames){
  const id=frames.slice(1).map(f=>f.from+f.to+(f.label.match(/=[QRBN]/)?.[0]??'')).join(',');
  const label=frames.slice(1).map((f,i)=>i===0||frames[i].fen.includes(' w ')?moveLabel(frames,i+1):f.label).join(' ');
  return {id,frames,label};
}

// Open the design example directly without changing the regular collection.
export function exampleVariations(sample){
  function play(...moves){
    const game=new Chess(sample.frames[0].fen);
    return [sample.frames[0],...moves.map(move=>{
      const {from,to,san}=game.move(move);
      return {from,to,fen:game.fen(),label:san};
    })];
  }
  return {lines:[lineEntry(play('d3','g6')),lineEntry(play('d3'))],frames:play('g4')};
}

function startLine(sample,variation){
  return {...clearSelection,frames:variation?sample.frames:sample.frames.slice(0,1),step:0,variation};
}

export function useAnalysis(sample,active,blocked){
  const [current,setLine]=useState(null);
  const [hint,light]=useState(false);
  // The study's direct Analysis link opens the example line.
  const line=current??(sample&&startLine(sample,sample.frames.length>1));
  const open=variation=>setLine(startLine(sample,variation));
  const jump=step=>setLine({...line,...clearSelection,step});
  useEffect(()=>{
    if(!active)setLine(null);
  },[active]);
  useEffect(()=>{
    if(!active||blocked||!line)return;
    const onKey=e=>{
      if(line.promotion||!['ArrowLeft','ArrowRight'].includes(e.key))return;
      e.preventDefault();
      jump(Math.max(0,Math.min(line.frames.length-1,line.step+(e.key==='ArrowRight'?1:-1))));
    };
    window.addEventListener('keydown',onKey);
    return ()=>window.removeEventListener('keydown',onKey);
  },[active,line,blocked]);
  return {line,open,jump,setLine,hint,light};
}

function Control({label,icon:Icon,...props}){
  return <button className="icon" aria-label={label} title={label} {...props}><Icon/></button>;
}

const flipped=[...SQUARES].reverse();
function PlayBoard({sample,medium,color,line,setLine,hint,hintControl,t}){
  const {step,frames,from,promotion}=line;
  const frame=frames[step];
  const game=new Chess(frame.fen);
  const turn=game.turn();
  const moves=from?game.moves({square:from,verbose:true}):[];
  const pointer=useRef(null);
  function play(to,promote){
    const move=moves.find(m=>m.to===to);
    if(!move)return setLine({...line,from:game.get(to)?.color===turn&&to!==from?to:null});
    if(move.promotion&&!promote)return setLine({...line,promotion:to});
    const played=game.move({from,to,promotion:promote});
    const next={from,to,fen:game.fen(),label:played.san};
    setLine({...line,...clearSelection,frames:[...frames.slice(0,step+1),next],step:step+1});
  }
  const order=sample.side==='b'?flipped:SQUARES;
  function down(e,square){
    pointer.current=null;
    if(!e.isPrimary||e.button!==0||game.get(square)?.color!==turn)return;
    pointer.current={square,selected:from===square,rect:e.currentTarget.parentElement.getBoundingClientRect()};
    e.currentTarget.setPointerCapture(e.pointerId);
    setLine({...line,from:square});
  }
  function up(e){
    const drag=pointer.current;
    if(!drag||!e.isPrimary)return;
    const x=Math.floor(8*(e.clientX-drag.rect.left)/drag.rect.width);
    const y=Math.floor(8*(e.clientY-drag.rect.top)/drag.rect.height);
    if(x<0||x>=8||y<0||y>=8)return;
    const to=order[8*y+x];
    if(to!==drag.square||drag.selected)play(to);
  }
  const cp=frames.map(f=>sample.cp[sample.frames.findIndex(s=>s.fen===f.fen)]);
  return <Board {...{medium,color,step,hint}} sample={{...sample,frames,cp}} analysis>
    {hintControl}
    <span className="setup-squares" data-fen={frame.fen} inert={!!promotion}>
      {order.map(square=><button key={square} aria-label={t('Square {square}',{square})} aria-pressed={from===square}
        className={moves.some(m=>m.to===square)?'legal':''}
        onPointerDown={e=>down(e,square)} onPointerUp={up} onPointerCancel={()=>{pointer.current=null}}
        onClick={e=>{if(!pointer.current||!e.detail)play(square);pointer.current=null}}/>)}
    </span>
    {promotion&&<span className="promotion" role="dialog" aria-label={t('Choose promotion piece')}>
      {['Q','R','B','N'].map(p=><PieceButton key={p} piece={turn+p} medium={medium} t={t} promoting onClick={()=>play(promotion,p.toLowerCase())}/>)}
      <Control label={t('Cancel promotion')} icon={X} onClick={()=>setLine({...line,...clearSelection})}/>
    </span>}
  </Board>;
}

function MoveStrip({frames,step,jump,t,Line}){
  const strip=useRef(null);
  function shadeEdges(bar){
    bar.classList.toggle('more-left',bar.scrollLeft>1);
    bar.classList.toggle('more-right',bar.scrollWidth-bar.clientWidth-bar.scrollLeft>1);
  }
  useLayoutEffect(()=>{
    const bar=strip.current;
    const active=bar.querySelector('[aria-current]');
    function center(){
      bar.scrollLeft=active.offsetLeft+(active.offsetWidth-bar.clientWidth)/2;
      shadeEdges(bar);
    }
    center();
    const observer=new ResizeObserver(center);
    observer.observe(bar);
    return ()=>observer.disconnect();
  },[step,frames]);
  return <div className="notation" ref={strip} onScroll={e=>shadeEdges(e.currentTarget)}>
    {frames.map((frame,i)=>{
      const label=i?moveLabel(frames,i):t('Start');
      const san=i?label.replace(/^\d+\.+ /,''):label;
      return <button key={i} onClick={()=>jump(i)} aria-label={label} aria-current={step===i?'step':undefined}>
        <span>{i>0&&<small>{label.slice(0,-san.length)}</small>}{san}{step===i&&<Line/>}</span>
      </button>;
    })}
  </div>;
}

function SketchBulb(){
  return <svg className="sketch-bulb" viewBox="0 0 36 36" stroke="currentColor"
    strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden="true">
    <path className="bulb-rays" d="M17.3 4L17 1M9.3 6.7L6.7 3.8M5.5 14.4L1.7 13.9M6.4 21.3L3.1 23M26.4 6.6L29 3.3M30.6 13.4L34 12.6M30 20.8L33.3 22.2" strokeWidth="1.85"/>
    <g transform="rotate(-7 18 18)">
      <path className="bulb-glass" d="M13.8 25.6C13 21.9 9 21.2 9 15.6C9 10.1 13 6.9 17.7 6.8C23.2 6.7 27.1 10.1 27.1 15.3C27 20 23.2 21.8 22.3 25.3Z" strokeWidth="1.9"/>
      <path d="M16.4 25.1Q16.2 20.3 14.3 16.3L17.1 18L18.6 15.5L20 17.8L21.9 15.8Q20.2 19.8 19.5 25" strokeWidth="1.4"/>
      <path d="M12.1 14.5Q12.7 11 15.8 10.1M23.6 9Q29 13.5 25.2 20.3M9 17.9Q9.2 20 12.2 22.9" opacity=".65" strokeWidth="1.25"/>
      <path d="M13.6 26L14.6 31L21.6 30.7L22.4 25.3Z" fill="currentColor" opacity=".22"/>
      <path d="M13.7 28.5L22.4 27.4M14.4 31.3L21.6 30.4M16.5 33Q18.4 34.3 20 32.8" strokeWidth="2"/>
    </g>
  </svg>;
}

function SketchBin(){
  return <svg className="sketch-bin" viewBox="0 0 32 32" fill="none" stroke="currentColor"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6.5 10.7Q7.1 19 9 27.1Q15.6 29 23.2 27.3L25.4 10.2Z" strokeWidth="1.85"/>
    <path d="M20 11L23.7 11 21.9 27 16.3 27.7Z" stroke="none" fill="currentColor" opacity=".16"/>
    <path d="M11.5 14L12.7 24M16 14.3L16.3 24.9M20.7 14L19.6 24.1" strokeWidth="1.45"/>
    <path d="M6.4 12.6L8.3 25.8M10 28.1Q17 29.5 23 27.8M23 15L20.4 19M23 18L20 23M22.8 21.2L19 26.4" opacity=".6"/>
    <g className="bin-lid" strokeWidth="1.85">
      <path d="M3.3 8.3Q4.5 5.5 7.7 5.6L24 5Q27.2 5 28 7.5Q16 7.4 3.3 8.3Z"/>
      <path d="M11.8 5L12.5 2.4Q16 1.6 19.2 2L20 4.9"/>
    </g>
  </svg>;
}

function VariationList({lines,active,restore,remove,expanded,toggle,t}){
  const listId=useId();
  const [pending,confirm]=useState(null);
  return <section className="saved-variations" onKeyDown={e=>{
    if(e.key==='Escape'&&pending){e.stopPropagation();confirm(null)}
  }}>
    <button className="board-tags-button" aria-expanded={expanded} aria-controls={listId}
      onClick={()=>{toggle();confirm(null)}}>
      {t('Variations')}<span className="tag-count">{lines.length}</span><ChevronDown/>
    </button>
    <ul className="saved-variations-list" id={listId} hidden={!expanded}>
      {lines.map(entry=><li key={entry.id}>
        {pending===entry.id?<div className="saved-variation-confirmation" role="group" aria-label={t('Delete this saved variation?')}>
          <p>{entry.label}</p>
          <button onClick={()=>confirm(null)}>{t('Cancel')}</button>
          <button className="danger-button" onClick={()=>{remove(entry.id);confirm(null)}}>{t('Delete')}</button>
        </div>:<div className="saved-variation-row">
          <button className="saved-variation-preview" title={entry.label} aria-current={entry.id===active?'true':undefined}
            onClick={()=>{restore(entry);confirm(null)}}>
            <span>{entry.label}</span>
          </button>
          <Control label={t('Delete variation')} icon={SketchBin} onClick={()=>confirm(entry.id)}/>
        </div>}
      </li>)}
    </ul>
  </section>;
}

export function Analysis({sample,medium,color,study,lib,Line}){
  const {line,setLine,hint,light,jump}=study;
  const {step,frames,variation,promotion}=line;
  const {t}=lib;
  const count=frames.length-1;
  const known=sample.frames.findIndex(frame=>frame.fen===frames[step].fen);
  const suggestion=known>=0?sample.frames[known+1]:null;
  const lines=sample.lines??[];
  const current=count?lineEntry(frames):null;
  const saved=lines.some(entry=>entry.id===current?.id);
  const save=()=>lib.update({...sample,lines:[current,...lines]});
  const remove=key=>lib.update({...sample,lines:lines.filter(entry=>entry.id!==key)});
  const restore=entry=>setLine({...line,...clearSelection,frames:entry.frames,step:0,expanded:false});
  const hintControl=!variation&&<span className="study-hint">
    <Control label={t(hint?'Hide best move':'Show best move')} icon={SketchBulb}
      aria-pressed={hint} disabled={!suggestion||!!promotion} onClick={()=>light(!hint)}/>
  </span>;
  return <div className="study-analysis">
    <PlayBoard {...{sample,medium,color,line,setLine,t,hintControl}} hint={!variation&&hint&&!promotion&&suggestion}/>
    <div className="study-controls" inert={!!promotion}>
      {count>0&&<nav aria-label={t('Variation moves')}>
        <div className="ticks">
          <div className="move-count">
            <Control label={t('Previous move')} icon={ChevronLeft} disabled={!step} onClick={()=>jump(step-1)}/>
            <output>{step} / {count}</output>
            <Control label={t('Next move')} icon={ChevronRight} disabled={step===count} onClick={()=>jump(step+1)}/>
          </div>
          <button className="save-line" disabled={saved} onClick={save}>
            {saved?<Check/>:<Plus/>}{t(saved?'Variation saved':'Save variation')}
          </button>
        </div>
        <MoveStrip {...{frames,step,jump,t,Line}}/>
      </nav>}
      {!!lines.length&&<VariationList {...{lines,restore,remove,t}} active={current?.id}
        expanded={!!line.expanded} toggle={()=>setLine({...line,expanded:!line.expanded})}/>}
    </div>
  </div>;
}
