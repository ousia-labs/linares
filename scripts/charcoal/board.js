import { pieceImage, randomSeed } from './pieces.js';

const palette = {
  lead: {blue:['#397f91','#2e7686','#368096'],green:['#698465','#61785b','#728a6c'], light:'#eeeade'},
  coal: {blue:['#17778a','#0d7187','#107d92'],green:['#59805c','#4d744d','#547955'], light:'#d8d5c9'},
  ink: {blue:['#70acbc','#599cb1','#66a6b6'],green:['#84a177','#8da77f','#86a17c'], light:'#fff9e9'}
};

function scratch(c,x,y,u,v,width,color) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x,y);
  c.lineTo(u,v);
  c.stroke();
}

function edge(c, x,y,u,v,scatter,rnd) {
  const count = Math.ceil(Math.hypot(u-x,v-y)/4);
  for (let i=1;i<=count;i++) c.lineTo(x+(u-x)*i/count+scatter*(rnd()-.5),y+(v-y)*i/count+scatter*(rnd()-.5));
}

// Draw a single sheet for the entire grid so the marks run across the seams.
// The piece chart alternates both colors on light and on dark squares.
const papers = new Map();
function paper(n,m,medium,color) {
  const key = [n,m,medium,color].join();
  if(papers.has(key)) return papers.get(key);
  const surface = document.createElement('canvas');
  surface.width = n*144;
  surface.height = m*144;
  const c = surface.getContext('2d');
  c.scale(1.44,1.44);
  const rnd = randomSeed(182713);
  const ink = medium==='ink', coal = medium==='coal', paint=palette[medium];
  c.fillStyle=paint.light;
  c.fillRect(0,0,n*100,m*100);
  for(let i=0;i<n*m;i++) {
    const file=i%n, rank=Math.floor(i/n);
    const dark=n===4 ? file>=2 : (file+rank)%2;
    c.save();
    c.translate(file*100,rank*100);
    c.beginPath();
    c.moveTo(0,0);
    const scatter = ink?7:coal?2:1.75;
    edge(c,0,0,100,0,scatter,rnd);
    edge(c,100,0,100,100,scatter,rnd);
    edge(c,100,100,0,100,scatter,rnd);
    edge(c,0,100,0,0,scatter,rnd);
    c.closePath();
    c.clip();
    if(dark) {
      c.fillStyle = paint[color][Math.floor(rnd()*3)];
      c.fillRect(-4,-4,108,108);
    }
    const slope = .56 + rnd()*.72;
    const slant = ink && rnd()<.5 ? -1 : 1;
    for(let k=0;k<260;k++){
      const x=rnd()*150-34,y=rnd()*155-10;
      const len=rnd()*60;
      const broad = k<14;
      c.globalAlpha=rnd()*(dark ? (ink ? .32 : coal ? .12 : .21) : (coal ? .12 : .06));
      scratch(c,x,y,x+slant*len,y-len*slope*(rnd()*.45+.8),broad?rnd()*13:rnd()*1.8,rnd()<.6?'#fff9ec':'#221d13');
    }
    c.restore();
  }
  const w=n*100,h=m*100;
  for(let i=0;i<=Math.max(m,n);i++) {
    function rule(x,y,u,v) {
      for(let j=0;j<(ink?4:2);j++){
        c.beginPath();
        c.strokeStyle=j?'#342f28a8':'#211f1bbb';
        c.lineWidth=j ? .64:ink ? 2.4:1.55;
        const d=(rnd()-.5)*(ink ? 7:3);
        c.moveTo(x+d,y+d);
        edge(c,x+d,y+d,u-d,v-d,1.6,rnd);
        c.stroke();
      }
    }
    if(i<=n) rule(i*100,0,i*100,h);
    if(i<=m) rule(0,i*100,w,i*100);
  }
  papers.set(key,surface);
  return surface;
}

function place(c,p,medium,index) {
  if(!p) return;
  const rnd=randomSeed((index+5)*8743);
  const ink=medium==='ink';
  const base=(p.type==='p'?28:37);
  c.save();
  c.translate(51,88);
  c.scale(1,.21);
  const shadow=c.createRadialGradient(0,0,6,6,1,base*1.35);
  shadow.addColorStop(0,'#1d1914cf');
  shadow.addColorStop(.71,'#24221c75');
  shadow.addColorStop(1,'#28201d00');
  c.fillStyle=shadow;
  c.fillRect(-48,-65,120,125);
  c.restore();
  for(let j=0;j<7;j++){
    const x=50+(rnd()-.5)*base*2;
    scratch(c,x,85+rnd()*8,x+4+rnd()*18,81+rnd()*9,rnd()*1.4,'#1e1b1866');
  }
  c.save();
  c.translate(50,50);
  c.rotate((rnd()-.5)*(ink ? .103 : .024));
  const size=medium==='coal'?100:ink?96:98;
  c.drawImage(pieceImage(p.type,p.color,medium),-size/2,-size/2,size,size);
  c.restore();
}

export function paintBoard(canvas,{squares,medium,color,from,to,chart=false,columns=8}) {
  const n=chart?4:columns, m=squares.length/n;
  const c=canvas.getContext('2d');
  c.setTransform(canvas.width/n/100,0,0,canvas.height/m/100,0,0);
  c.drawImage(paper(n,m,medium,color),0,0,100*n,100*m);
  squares.forEach((p,i)=>{
    c.save();
    c.translate((i%n)*100,Math.floor(i/n)*100);
    if(i===from || i===to){
      c.fillStyle='#ffde5894';
      c.fillRect(0,0,100,100);
    }
    place(c,p,medium,i);
    c.restore();
  });
}

export function drawHint(canvas,start,finish) {
  // A translucent wax-pencil arrow, always on top of the ink.
  const c=canvas.getContext('2d');
  c.save();
  const x=(start%8)*100+50,y=Math.floor(start/8)*100+50;
  const u=(finish%8)*100+50,v=Math.floor(finish/8)*100+50;
  const len=Math.hypot(u-x,v-y);
  c.translate(x,y);
  c.rotate(Math.atan2(v-y,u-x));
  c.beginPath();
  c.moveTo(17,-10);
  c.lineTo(len-42,-8);c.lineTo(len-44,-25);c.lineTo(len-1,0);c.lineTo(len-44,25);
  c.lineTo(len-42,9);c.lineTo(17,11);c.closePath();
  c.strokeStyle='#50401699';c.lineWidth=3;c.stroke();
  c.fillStyle='#ffd663df';c.fill();
  c.restore();
}
