import React, { useLayoutEffect, useRef } from 'react';
import { randomSeed } from './pieces.js';

// Keep the logo's 36-unit squares and 8-unit gutters. Four units of paper
// around each square leave room for the pencil to travel past a corner.
const scale=5, tile=44*scale;
const drawings=new Map();
function pencil(color,seed,frame){
  const paper=document.createElement('canvas');
  paper.width=paper.height=tile;
  const c=paper.getContext('2d');
  c.scale(scale,scale);
  c.translate(4,4);
  c.strokeStyle=c.fillStyle=color;
  c.lineCap=c.lineJoin='round';
  const random=randomSeed(seed), hand=randomSeed(seed+frame*237+93);
  const shift=()=>hand()-.5;
  const corners=[[0,0],[36,0],[36,36],[0,36]].map(([x,y])=>[
    x+random()-.5+shift()*.55,y+random()-.5+shift()*.55
  ]);
  const shape=new Path2D();
  shape.moveTo(...corners[0]);
  function line(x,y,u,v,width,alpha){
    c.beginPath();
    c.moveTo(x,y);
    c.quadraticCurveTo((x+u)/2+shift(),(y+v)/2+shift(),u,v);
    c.lineWidth=width;
    c.globalAlpha=alpha;
    c.stroke();
  }
  corners.forEach(([x,y],i)=>{
    const [u,v]=corners[(i+1)%4];
    shape.quadraticCurveTo((x+u)/2+shift(),(y+v)/2+shift(),u,v);
    // One heavy contour with a few light, overshooting construction lines.
    for(let k=0;k<6;k++){
      const over=hand()*.066;
      line(x+(x-u)*over+shift()*1.7,y+(y-v)*over+shift()*1.7,
        u+(u-x)*over+shift()*1.7,v+(v-y)*over+shift()*1.7,
        k===0?.85:.22,k===0?.92:.45);
    }
  });
  c.save();
  c.clip(shape);
  c.globalAlpha=.86;
  c.fillRect(-2,-2,40,40);
  // Follow the same diagonal as the animated pencil. Let the paper show
  // through between strokes, keeping the grain fixed as the outline boils.
  c.globalCompositeOperation='destination-out';
  for(let i=0;i<165;i++){
    const x=random()*36, y=random()*36, d=1+random()*15;
    line(x-d,y+d*.83,x+d,y-d*.83,.1+random()**4*.85,.04+random()**3*.36);
  }
  for(let i=0;i<2500;i++){
    c.globalAlpha=random()**3*.76;
    c.fillRect(random()*36,random()*36,.15+random()*.5,.1+random()*.28);
  }
  c.globalCompositeOperation='source-over';
  for(let sum=-1;sum<68;sum+=.95){
    line(-2,sum+1.6,38,sum-31.5,.4+random()*1.25,.25+random()*.68);
  }
  c.restore();
  return paper;
}

function artwork(dark){
  if(!drawings.has(dark)){
    const ink=dark?'#fffaf0':'#1c1c1a', blue=dark?'#5fc2dc':'#00758f';
    drawings.set(dark,Array.from({length:4},(_,i)=>[
      pencil(ink,123,i),pencil(ink,873,i),pencil(blue,342,i)
    ]));
  }
  return drawings.get(dark);
}

// Back-and-forth strokes, each exposing a little more of the blue pencil.
function shade(c,blue,amount){
  c.save();
  c.translate(0,tile);
  c.globalAlpha=.12;
  c.drawImage(blue,0,0);
  c.globalAlpha=1;
  c.scale(scale,scale);
  const t=amount*18;
  const pass=Math.floor(t);
  const tip=(1-Math.cos((t-pass)*Math.PI))/2;
  // A shorter stroke near a corner, a longer one across the middle.
  const low=Math.max(-2,(pass*4.5-46)/.83);
  const high=Math.min(46,(pass*4.5+3)/.83);
  c.beginPath();
  c.moveTo(-2,-2);
  c.lineTo(-2,46);
  for(let i=0;i<=96;i++){
    const x=i*.5-2;
    const across=(x-low)/(high-low);
    const distance=tip-(pass%2?1-across:across);
    const progress=pass+Math.min(1,Math.max(0,.5+distance*12));
    const grain=Math.sin(i*.72+pass)*.62+Math.cos(i*2.1)*.57+Math.sin(i*.09+pass)*.68;
    const y=progress*4.5-x*.83-3+grain;
    c.lineTo(x,y);
  }
  c.lineTo(46,-2);
  c.clip();
  c.drawImage(blue,0,0,44,44);
  c.restore();
}

export function LoadingMark({label,paused=false,replay=0}){
  const ref=useRef(null), elapsed=useRef(0);
  useLayoutEffect(()=>{elapsed.current=0},[replay]);
  useLayoutEffect(()=>{
    const node=ref.current, c=node.getContext('2d');
    const frames=artwork(!!node.closest('.night'));
    const reduce=matchMedia('(prefers-reduced-motion: reduce)');
    let request,lastTime,previous;
    function paint(still){
      const time=elapsed.current%3200;
      const frame=still?0:[0,1,2,1,3,2][Math.floor(time/165)%6];
      const fill=still?1:Math.max(0,Math.min(1,(time-80)/1300,(3200-time)/620));
      const key=frame+':'+fill;
      if(previous===key)return;
      previous=key;
      const [top,right,blue]=frames[frame];
      c.clearRect(0,0,node.width,node.height);
      c.drawImage(top,0,0);
      c.drawImage(right,tile,tile);
      shade(c,blue,fill);
    }
    function tick(now){
      elapsed.current+=now-(lastTime??now);
      lastTime=now;
      paint(false);
      request=requestAnimationFrame(tick);
    }
    function start(){
      cancelAnimationFrame(request);
      lastTime=undefined;
      paint(reduce.matches);
      if(!paused&&!reduce.matches)request=requestAnimationFrame(tick);
    }
    start();
    reduce.addEventListener('change',start);
    return ()=>{cancelAnimationFrame(request);reduce.removeEventListener('change',start)};
  },[paused,replay]);
  return <canvas ref={ref} className="loading-mark" role="status" aria-label={label}
    width={2*tile} height={2*tile}/>;
}
