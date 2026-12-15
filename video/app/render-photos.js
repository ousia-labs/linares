// Standalone fixture renderer. No WebGL or camera access is needed in the study.
import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Chess } from 'chess.js';
import { knight } from '../walk/knight.js';
import { positions } from './positions.js';
import { randomSeed } from './pieces.js';

const rnd=randomSeed(132);
const foot=[[0,0],[.96,0],[1,.065],[1,.17],[.97,.23],[.88,.27],[.86,.31],[.92,.36],[.9,.45],[.8,.52],[.75,.56]];
const shaft=[...foot,[.56,.84],[.4,1.37],[.35,1.96],[.44,2.14],[.66,2.2],[.68,2.31],[.47,2.39],[.45,2.45],[.56,2.49],[.55,2.58],[.4,2.6]];
const profiles={
  p:[...shaft,[.35,2.66],[.58,2.92],[.6,3.2],[.46,3.5],[.23,3.65],[0,3.69]],
  n:[...foot,[.65,.69],[.64,.8],[.79,.86],[.8,.95],[.74,1],[0,1.02]],
  r:[...foot,[.6,.68],[.55,1.23],[.58,1.98],[.68,2.07],[.8,2.14],[.83,2.28],[.82,2.48],[.54,2.48],[.51,2.34],[0,2.34]],
  b:[...shaft,[.34,2.69],[.5,2.89],[.49,3.16],[.27,3.54],[.1,3.69],[.14,3.82],[0,3.96]],
  q:[...shaft,[.38,2.95],[.63,3.44],[.71,3.69],[.55,3.8],[.32,3.89],[.14,4],[.2,4.14],[.13,4.29],[0,4.34]],
  k:[...shaft,[.42,3.04],[.61,3.36],[.64,3.47],[.42,3.59],[.26,3.66],[0,3.67]]
};
const scale={p:.245,r:.32,n:.318,b:.312,q:.346,k:.365};
const materials={
  w:new T.MeshStandardMaterial({color:0xebd4ad,roughness:.39}),
  b:new T.MeshStandardMaterial({color:0x221b18,roughness:.36})
};

function man(type,side){
  const piece=new T.Group();
  const mat=materials[side];
  function add(shape,x=0,y=0,z=0){
    const part=new T.Mesh(shape,mat);
    part.position.set(x,y,z);
    piece.add(part);
    return part;
  }
  const curve=new T.SplineCurve(profiles[type].map(([r,y])=>new T.Vector2(r,y)));
  add(new T.LatheGeometry(curve.getPoints(120),60));
  if(type==='n'){
    const carving=knight(()=>mat);
    carving.position.set(.13,1,0);
    carving.scale.setScalar(1.13);
    carving.rotation.y=side==='w'?-.36:Math.PI-.36;
    piece.add(carving);
  }
  if(type==='r') for(let i=0;i<6;i++)add(new T.CylinderGeometry(.8,.82,.34,12,1,false,i*Math.PI/3,.61),0,2.63);
  if(type==='q') for(let i=0;i<9;i++)add(new T.SphereGeometry(.105,12,9),Math.sin(i*.698)*.666,3.78,Math.cos(i*.698)*.666);
  if(type==='k'){
    add(new T.BoxGeometry(.23,1,.23),0,4.07);
    add(new T.BoxGeometry(.83,.23,.23),0,4.16);
  }
  if(type==='b'){
    const notch=add(new T.BoxGeometry(.038,.55,.48),-.12,3.29,.15);
    notch.rotation.z=.58;
    notch.material=new T.MeshStandardMaterial({color:0x211c14});
  }
  piece.scale.setScalar(scale[type]);
  piece.rotation.y=(rnd()-.5)*.24;
  piece.traverse(obj=>{if(obj.isMesh)obj.receiveShadow=obj.castShadow=true});
  return piece;
}

function grain(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1200;
  const c=canvas.getContext('2d');
  c.fillStyle='#efe4d9';
  c.fillRect(0,0,1200,1200);
  for(let i=0;i<6500;i++){
    const y=rnd()*1200,x=rnd()*1550-400;
    const wave=s=>6*Math.sin(s*.01+y*.012)+3*Math.sin(s*.02+y*.001);
    c.strokeStyle=rnd()>.52?'#fff':'#531f02';
    c.globalAlpha=rnd()*.18;
    c.lineWidth=rnd()*2;
    c.beginPath();
    for(let j=0;j<20;j++) c.lineTo(x+j*24,y+wave(x+j*24)+rnd()*.85);
    c.stroke();
  }
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  return texture;
}

export function renderPhotos(){
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(928,928);
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  const scene=new T.Scene();
  scene.environment=new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment(),.08).texture;
  scene.environmentIntensity=.56;
  const light=new T.DirectionalLight(0xfff8ec,1.96);
  light.position.set(-6.3,8.5,-4.5);
  light.castShadow=true;
  light.shadow.mapSize.set(2048,2048);
  Object.assign(light.shadow.camera,{left:-7,right:7,bottom:-7,top:7,near:1,far:24});
  light.shadow.normalBias=.012;
  light.shadow.radius=6;
  scene.add(light,new T.HemisphereLight(0xe4efff,0xa36c4f,.54));
  const map=grain();
  function slab(w,h,d,x,y,z,color){
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color,map,roughness:.53}));
    mesh.position.set(x,y,z);
    mesh.castShadow=mesh.receiveShadow=true;
    scene.add(mesh);
    return mesh;
  }
  slab(35,.4,32,0,-.52,0,0x564236);
  slab(8.76,.28,8.76,0,-.173,0,0x573926);
  slab(8.21,.028,8.21,0,-.028,0,0xdeb37a);
  slab(8.12,.02,8.12,0,-.011,0,0x3c271c);
  for(let row=0;row<8;row++)for(let file=0;file<8;file++){
    const tile=slab(1,.02,1,file-3.5,0,row-3.5,(row+file)%2?0x815b40:0xead8b4);
    tile.rotation.y=Math.floor(rnd()*4)*Math.PI/2;
    tile.material.color.multiplyScalar(.94+rnd()*.09);
  }
  const camera=new T.PerspectiveCamera(35,1,.1,65);
  camera.position.set(.28,15.7,6.45);
  camera.lookAt(0,.35,.65);
  const contact=document.createElement('canvas');
  contact.width=contact.height=128;
  const ctx=contact.getContext('2d'),g=ctx.createRadialGradient(64,64,30,64,64,63);
  g.addColorStop(0,'#000c');g.addColorStop(.24,'#0006');g.addColorStop(.63,'#0002');g.addColorStop(1,'#0000');
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
  const shade=new T.MeshBasicMaterial({map:new T.CanvasTexture(contact),transparent:true,depthWrite:false});
  const pieces=new T.Group();
  scene.add(pieces);
  return positions.map(sample=>{
    pieces.clear();
    const board=new Chess(sample.frames[0].fen).board().flat();
    if(sample.side==='b')board.reverse();
    board.forEach((p,i)=>{
      if(!p)return;
      const obj=man(p.type,p.color);
      obj.position.set(i%8-3.5+(rnd()-.5)*.09,.012,Math.floor(i/8)-3.5+(rnd()-.5)*.09);
      const d=scale[p.type]*3.65;
      const shadow=new T.Mesh(new T.PlaneGeometry(d,d),shade);
      shadow.rotation.x=-Math.PI/2;
      shadow.position.copy(obj.position);
      pieces.add(obj,shadow);
    });
    renderer.render(scene,camera);
    return renderer.domElement.toDataURL('image/jpeg',.91);
  });
}
