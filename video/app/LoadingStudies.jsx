import React, { useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Maximize2, Minimize2, Moon, Pencil, Sun } from 'lucide-react';
import blackKnight from '../../src/art/bN.webp';
import whiteKnight from '../../src/art/wN.webp';
import knight from './loading-square.png';
import rook from './loading-rook.png';
import headerKnight from '../../src/art/header-knight.png';
import { LaunchArtwork } from '../../src/art/LaunchArtwork';
import court from '../../src/art/launch/court.webp';
import bend from '../../src/art/launch/bend.webp';
import rivals from '../../src/art/launch/rivals.webp';
import gambit from '../../src/art/launch/gambit.webp';
import queen from './loading-square-queen.png';
import rooks from './loading-square-rooks.png';
import bishops from './loading-square-bishops.png';
import kings from './loading-square-kings.png';
import { LoadingMark } from './LoadingMark.jsx';
import './loading.css';

const clamp=n=>Math.min(1,Math.max(0,n));
const mix=(a,b,t)=>a+(b-a)*t;
function ease(value){
  const t=clamp(value);
  return t*t*(3-2*t);
}

// Each illustration has a fully composed still for reduced motion.
function useDrawing(paused,draw){
  const ref=useRef(null), time=useRef(0);
  useLayoutEffect(()=>{
    const node=ref.current, reduce=matchMedia('(prefers-reduced-motion: reduce)');
    const paint=draw(node);
    let frame,last;
    function tick(now){
      time.current+=Math.max(0,now-(last??now));
      last=now;
      paint(time.current/1000,reduce.matches);
      if(!paused&&!reduce.matches)frame=requestAnimationFrame(tick);
    }
    function start(){
      cancelAnimationFrame(frame);
      last=undefined;
      paint(time.current/1000,reduce.matches);
      if(!paused&&!reduce.matches)frame=requestAnimationFrame(tick);
    }
    start();
    reduce.addEventListener('change',start);
    return ()=>{cancelAnimationFrame(frame);reduce.removeEventListener('change',start)};
  },[paused,draw]);
  return ref;
}

function Labyrinth({paused,dark}){
  return <LaunchArtwork paused={paused} dark={dark} className="knight" image={headerKnight}>Linares</LaunchArtwork>;
}

// Compatible contours for a chess annotation, its answer, and the top
// square of the logo. The blue full stop stays on screen throughout.
const question=[-39,-19, -38,-66,40,-69,40,-24, 40,3,11,1,11,22,
  -10,22, -10,-8,17,-8,17,-24, 17,-42,-16,-41,-17,-19];
const answer=[-12,-55, -4,-55,4,-55,12,-55, 12,-30,10,-3,9,22,
  -9,22, -10,-3,-12,-30,-12,-55, -12,-55,-12,-55,-12,-55];
const square=[-15,-34, -5,-34,5,-34,15,-34, 15,-24,15,-14,15,-4,
  -15,-4, -15,-14,-15,-24,-15,-34, -15,-34,-15,-34,-15,-34];
function annotate(node){
  const [ink,right,dot,flourish]=node.children;
  return (seconds,still)=>{
    const t=still?3.2:seconds%4.6;
    const resolve=ease((t-1.03)/.43), form=ease((t-2.27)/.55);
    const reset=ease((t-4.1)/.5);
    const points=question.map((x,i)=>mix(mix(mix(x,answer[i],resolve),square[i],form),x,reset));
    const part=(i,n)=>points.slice(i,i+n).join(' ');
    const logo=form*(1-reset);
    const x=100-19*logo;
    ink.setAttribute('d',`M${part(0,2)} C${part(2,12)} L${part(14,2)} C${part(16,12)} Z`);
    ink.setAttribute('transform',`translate(${x} 100)`);
    dot.setAttribute('transform',`translate(${x} ${143-24*logo}) scale(${.75+.25*logo})`);
    const emerge=ease((t-2.46)/.4)*(1-ease((t-4.05)/.32));
    right.setAttribute('transform',`translate(${x+38*emerge} ${143-24*logo}) scale(${emerge})`);
    const ping=clamp((t-1.36)/.5);
    flourish.setAttribute('opacity',Math.sin(ping*Math.PI));
    flourish.setAttribute('transform',`translate(100 52) scale(${.6+.55*ping})`);
  };
}
function Aha({paused}){
  const ref=useDrawing(paused,annotate);
  return <svg ref={ref} className="annotation-load" viewBox="0 0 200 200" fill="currentColor" aria-hidden="true">
    <path/>
    <rect x="-15" y="-15" width="30" height="30"/>
    <rect x="-15" y="-15" width="30" height="30" fill="var(--signal)"/>
    <path d="M-25 -7l-10 -5M-19 -19l-5 -9M20 -18l6 -10M25 -7l10 -5" fill="none" stroke="var(--signal)" strokeWidth="3.5" strokeLinecap="round"/>
  </svg>;
}

// A closed tour of four legal knight moves, projected onto the paper.
const tour=[[0,1],[2,0],[3,2],[1,3]];
function project(x,y){
  const depth=(x-2)*.6+(y-2)*.8, scale=1/(1-.055*depth);
  return [200+((x-2)*.8-(y-2)*.6)*58*scale,212+depth*31*scale,scale];
}
const xy=(x,y)=>project(x,y).slice(0,2).join(' ');
const tilePath=(x,y)=>`M${xy(x,y)}L${xy(x+1,y)}L${xy(x+1,y+1)}L${xy(x,y+1)}Z`;
const linePath=(i,flip)=>{
  const point=v=>flip?xy(v,i):xy(i,v);
  return 'M'+point(-.19)+'L'+point(4.21);
};
const squares=Array.from({length:16},(_,i)=>[i%4,Math.floor(i/4)]);
const lines=[0,1,2,3,4].flatMap(i=>[linePath(i,false),linePath(i,true)]);
function hop(node){
  const [tiles,shadow,landing,knight]=node.querySelectorAll('[data-motion]');
  return (seconds,still)=>{
    const beat=still?0:seconds/1.24;
    const index=Math.floor(beat)%tour.length, next=(index+1)%tour.length;
    const t=beat%1, u=clamp((t-.49)/.42);
    const [a,b]=tour[index],[c,d]=tour[next];
    const [x,y,size]=project(.5+mix(a,c,u),.5+mix(b,d,u));
    const height=4*u*(1-u), lift=height*68*size;
    const tilt=(Math.sin(Math.PI*2*u)*7-3*Math.sin(Math.PI*clamp((t-.41)/.08)))*Math.sign(c-a);
    const light=ease((t-.28)/.26);
    for(let i=0;i<tour.length;i++){
      tiles.children[i].style.opacity=i===index?1-light:i===next?light:0;
    }
    shadow.setAttribute('transform',`translate(${x+lift*.16} ${y}) scale(${size*(1+height*.25)})`);
    shadow.setAttribute('opacity',.8-height*.62);
    knight.setAttribute('transform',`translate(${x} ${y-lift}) scale(${size}) rotate(${tilt})`);
    const ring=still?1:clamp(((t+.09)%1)/.22);
    landing.setAttribute('transform',`translate(${x} ${y}) scale(${size*(.6+.65*ring)})`);
    landing.setAttribute('opacity',Math.sin(Math.PI*ring));
  };
}
function KnightMove({paused,dark}){
  const ref=useDrawing(paused,hop);
  return <svg ref={ref} className="jump-load" viewBox="0 0 400 400" aria-hidden="true">
    {squares.map(([x,y],i)=>(x+y)%2===1&&<path key={i} d={tilePath(x,y)} fill="currentColor" opacity=".14"/>)}
    <g data-motion="" fill="var(--signal)">{tour.map(([x,y],i)=><path key={i} d={tilePath(x,y)}/>)}</g>
    <g fill="none" stroke="currentColor" strokeLinecap="round">
      {lines.map((d,i)=><g key={i}>
        <path d={d} strokeWidth="1.25" opacity=".64"/>
        <path d={d} strokeWidth=".8" opacity=".32" transform={`rotate(${i%2 ? .54 : -.59} 200 210)`}/>
      </g>)}
    </g>
    <g data-motion="" fill="#130f0a">
      <ellipse cx="9" rx="33" ry="12" opacity=".12"/>
      <ellipse cx="3" rx="25" ry="9" opacity=".25"/>
      <ellipse rx="21" ry="6" opacity=".6"/>
    </g>
    <path data-motion="" d="M-27 -12l-9 -6M-32 -4l-11 -1M27 -13l9 -7M32 -5l11 -2"
      stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>
    <image data-motion="" href={dark?whiteKnight:blackKnight} x="-48" y="-83" width="96" height="96"/>
  </svg>;
}

const launchScenes = [
  {name:'Court',image:court},
  {name:'Bend',image:bend},
  {name:'Rivals',image:rivals},
  {name:'Gambit',image:gambit,art:'gambit'}
];
export function randomLaunchScene(previous){
  const choices=launchScenes.filter(scene=>scene!==previous);
  return choices[Math.floor(Math.random()*choices.length)];
}
const blueSquare=[
  {id:'Loading',name:'Random'},
  ...launchScenes.map(scene=>({...scene,id:'loading-'+scene.name.toLowerCase()}))
];
const otherPieces=[
  {id:'loading-original',name:'Blue square',image:knight},
  {id:'loading-queen',name:'Queen',image:queen},
  {id:'loading-rooks',name:'Rooks',image:rooks},
  {id:'loading-bishops',name:'Bishops',image:bishops},
  {id:'loading-kings',name:'Kings',image:kings}
];
const earlierArt=[
  {id:'loading-rook',name:'The rook',art:'rook',image:rook},
  {id:'loading-knight',name:'Original knight',art:'knight',image:headerKnight}
];
const scenes=[...blueSquare,...otherPieces,...earlierArt];
export function loadingPage(hash){
  if(hash==='#loading-ideas')return 'loading-ideas';
  return scenes.find(({id})=>hash==='#'+id.toLowerCase())?.id;
}

export function LoadingStudies({page,navigate,dark,setNight,paused,replay,label,shuffled}){
  const [solo,focus]=useState(false);
  if(page==='loading-ideas')return <>
    <button className="reference-toggle" onClick={()=>navigate('Loading')}><ArrowLeft/>Labyrinth artwork</button>
    <EarlierIdeas {...{dark,paused,replay,label}}/>
  </>;
  const scene=page==='Loading'?shuffled:scenes.find(s=>s.id===page);
  const sceneButton=({id,name})=><button key={id} onClick={()=>navigate(id)} aria-pressed={page===id}>{name}</button>;
  return <div className={'directions paired '+(solo?'solo':'')}>
    <nav className="compact scenes" aria-label="Blue square variations">
      {blueSquare.map(sceneButton)}
    </nav>
    <main>
      {[false,true].map(night=>{
        const name=night?'Dark':'Light';
        return <section key={name} className={`trial coal ${night?'night':'day'} ${night===dark?'chosen':''}`} aria-label={name}>
          <div className="caption">
            {night?<Moon/>:<Sun/>}<h2>{name}</h2>
            <button aria-label={solo?'Compare light and dark':'Enlarge '+name}
              onClick={()=>{setNight(night);focus(!solo)}}>
              {solo?<Minimize2/>:<Maximize2/>}
            </button>
          </div>
          <div className="phone loading" role="img" aria-label={scene.name+' · '+name}>
            <LaunchArtwork key={replay} paused={paused} dark={night} className={scene.art} image={scene.image}/>
          </div>
        </section>;
      })}
    </main>
    <nav className="compact earlier-art" aria-label="Earlier artwork">
      <div>{otherPieces.map(sceneButton)}</div>
      <div>
        {earlierArt.map(sceneButton)}
        <button onClick={()=>navigate('loading-ideas')}>Earlier ideas<ArrowRight/></button>
      </div>
    </nav>
  </div>;
}

const concepts=[
  {name:'Labyrinth',Scene:Labyrinth},{name:'Aha!',Scene:Aha},{name:'Knight’s move',Scene:KnightMove},
  {name:'Pencil',Scene:LoadingMark}
];
function EarlierIdeas({dark,paused,replay,label}){
  const [active,choose]=useState(0);
  const [solo,focus]=useState(false);
  const shown=solo?concepts:concepts.slice(0,3);
  return <div className={'directions '+(solo?'solo':'')}>
    <nav className="compact" aria-label="Loading concepts">
      {shown.map(({name},i)=><button key={name} onClick={()=>choose(i)} aria-pressed={i===active}>{name}</button>)}
    </nav>
    <main>
      {shown.map(({name,Scene},i)=>
        <section key={name} className={`trial coal ${dark?'night':'day'} ${active===i?'chosen':''}`} aria-label={name}>
          <div className="caption">
            <span>0{i+1}</span><h2>{name}</h2>
            <button aria-label={solo?'Compare all':'Enlarge '+name} onClick={()=>{choose(solo?Math.min(i,2):i);focus(!solo)}}>
              {solo?<Minimize2/>:<Maximize2/>}
            </button>
          </div>
          <div className="phone loading" role="img" aria-label={name}>
            <Scene key={replay} {...{paused,dark,label}} wordmark/>
          </div>
        </section>)}
    </main>
    <button className="reference-toggle" onClick={()=>{choose(solo?0:3);focus(!solo)}}>
      {solo?<><Minimize2/>Compare all</>:<><Pencil/>Previous sketch</>}
    </button>
  </div>;
}
