import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Chess } from 'chess.js';
import { ArrowLeft, ChevronLeft, Sun, Moon, ChevronDown, Maximize2, Minimize2,
  RotateCcw, MessageCircle, LayoutGrid, ChartNoAxesColumn, ChessKnight, Settings, Pause, Play } from 'lucide-react';
import { Chat, Analysis, useAnalysis, exampleVariations } from './Study.jsx';
import { Library, useLibrary, sheetLinks } from './Library.jsx';
import { paintBoard } from './board.js';
import './style.css';
import './library.css';
import { Preferences, usePreferences } from './Settings.jsx';
import { PhotoFlow, photoHeading } from './Photo.jsx';
import { goBackInReview } from './photo.js';
import { LoadingStudies, loadingPage } from './LoadingStudies.jsx';
import { randomLaunchScene } from '../../src/art/LaunchArtwork';

const studies = [
  {id:'lead', name:'Graphite'},
  {id:'coal', name:'Charcoal', theme:'night'},
  {id:'ink', name:'Sketchbook'}
];
const charcoalModes = [
  {id:'light', name:'Light', medium:'coal', theme:'day', icon:Sun},
  {id:'dark', name:'Dark', medium:'coal', theme:'night', icon:Moon}
];
const views = [['Positions', LayoutGrid],['Chat',MessageCircle],['Analysis',ChartNoAxesColumn],['Pieces',ChessKnight],['Loading',Mark]];

function Mark(){
  return <svg viewBox="0 0 80 80" className="mark" aria-hidden="true">
    <path d="M0 0h36v36H0zM44 44h36v36H44z" fill="currentColor"/>
    <path fill="var(--blue)" d="M0 44h36v36H0z"/>
  </svg>;
}

function Action({name,icon:Icon,onClick}) {
  return <button className="icon" title={name} aria-label={name} onClick={onClick}><Icon/></button>;
}

function Line({className=''}) {
  return <svg className={'line '+className} viewBox="0 0 180 9" preserveAspectRatio="none" aria-hidden="true">
    <path d="M1 6 Q58 1 173 4 Q131 3 28 8 Q81 3 179 6" fill="none" stroke="currentColor" strokeWidth="1.5"/>
  </svg>;
}

function Art({medium}) {
  if(medium==='lead') return <div className="etching" aria-hidden="true"/>;
  if(medium==='coal') return <div className="aisle" aria-hidden="true" />;
  return <svg className="marginalia" viewBox="0 0 150 122" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" strokeLinecap="round">
    <defs>
      <pattern id="hatch" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
        <path strokeWidth="1.2" d="M1.5 0V3" />
      </pattern>
      <g id="pawn">
        <path fill="#faf5e7" d="M-23 0 Q1 7 22-1 L21-6 18-9 Q19-13 13-16 Q6-25 7-35 Q14-40 7-42 C22-64-21-66-7-42 Q-14-39-7-36 Q-5-26-13-15 Q-19-13-18-9 Q-24-6-23 0Z" />
        <path fill="url(#hatch)" strokeWidth=".75" d="M-3-60 Q7-52-1-42 L3-35 L1-17 L8-10 L5 3 L22 0 L19-10 L12-16 L6-37 L9-40 L7-42 Q18-58-3-60Z" />
        <path d="M-8-42 Q-3-38 7-42 M-8-37 Q0-34 7-37 M-13-16 Q-6-12 11-15 M-18-10 Q4-6 20-11 M-25-3 Q-19 6 18 2 M-10-47 Q-13-57-2-60" />
      </g>
    </defs>
    <g transform="rotate(10 78 67)">
      <path d="M1 87l106 13-34 5 57-1-98-18 83 21-43-3 67-6-88-9 M16 90l49 11 M63 98l48 11" strokeWidth="1.1" opacity=".8"/>
      <use href="#pawn" transform="translate(88 87) scale(1.23)" />
      <use href="#pawn" transform="translate(49 93) rotate(-17) scale(.84)" />
    </g>
    <path d="M67 8l3 9 M46 21l9 6 M54 10l7 10" stroke="var(--accent)" strokeWidth="2.5"/>
  </svg>;
}

function Header({medium,title,sub,back,backName,prefs,blocked}) {
  return <header className={title.length>11?'mast long-title':'mast'}>
    <Art medium={medium}/>
    <div className="mast-buttons" inert={blocked}>
      {back && <Action name={backName||"Back"} icon={backName?ChevronLeft:ArrowLeft} onClick={back}/>}
      {prefs && <button className="icon gear" aria-label={prefs.t('Settings')} title={prefs.t('Settings')}
        aria-haspopup="dialog" onClick={prefs.open}><Settings/></button>}
    </div>
    {title&&<div className="naming">
      <h2 title={title}>{title}{medium==='ink' && <Line/>}</h2>
      {sub && <div className="byline">{sub}</div>}
    </div>}
  </header>;
}

const set=['k','q','r','b','n','p'].flatMap(type=>['w','b','w','b'].map(color=>({type,color})));
const ranks = new Chess().board().flat();
function Specimens({medium,color,dark,switchSide}){
  const ref=useRef(null), strip=useRef(null);
  useLayoutEffect(()=>paintBoard(ref.current,{squares:set,medium,color,chart:true}),[medium,color]);
  useLayoutEffect(()=>paintBoard(strip.current,{squares:dark?ranks.slice(0,16):ranks.slice(-16),medium,color}),[medium,color,dark]);
  return <>
    <div className="samples">
      <div>{['King','Queen','Rook','Bishop','Knight','Pawn'].map(name=><span key={name}>{name}</span>)}</div>
      <div className="board-art">
        <canvas ref={ref} width="1000" height="1500" role="img" aria-label="Each piece in white and black on light and dark squares"/>
      </div>
    </div>
    <div className="scale-check">
      <div>At board size <button onClick={switchSide} aria-label="Switch piece color"><RotateCcw/>{dark?'Black':'White'}</button></div>
      <div className="board-art"><canvas ref={strip} width="1152" height="288" role="img" aria-label={(dark?'Black':'White')+' starting ranks'}/></div>
    </div>
  </>;
}

function viewFromURL(){
  const loading=loadingPage(location.hash);
  if(loading)return loading;
  if(location.hash==='#explore')return 'Explore';
  if(location.hash==='#variations')return 'Variations';
  if(sheetLinks[location.hash]||location.hash==='#settings') return 'Positions';
  return views.find(([label])=>'#'+label.toLowerCase()===location.hash)?.[0] ?? 'Chat';
}
function App(){
  const prefs=usePreferences();
  const lib=useLibrary(prefs.t);
  const [requested,showScreen]=useState(viewFromURL);
  const analysisLink=requested==='Explore'||requested==='Variations';
  const screen=requested.startsWith('loading-')?'Loading':
    !lib.items.length && (requested==='Chat'||requested==='Analysis'||analysisLink) ? 'Positions' : analysisLink?'Analysis':requested;
  const [paused,pause]=useState(false);
  const [replay,restart]=useState(0);
  const [shuffled,shuffle]=useState(randomLaunchScene);
  const [night,setNight]=useState(()=>matchMedia('(prefers-color-scheme: dark)').matches);
  const photoScreen=screen==='Positions' && (lib.pane==='processing'||lib.pane==='review');
  const [charcoal,compare]=useState(()=>new URLSearchParams(location.search).get('style')==='charcoal');
  const styles=charcoal ? charcoalModes : studies;
  const [dark,setDark]=useState(false);
  function replayLoading(next) {
    if(next==='Loading')shuffle(randomLaunchScene);
    pause(false);
    restart(n=>n+1);
  }
  function setScreen(next) {
    if(prefs.page)prefs.close();
    lib.close();
    if(next==='Loading')replayLoading(next);
    showScreen(next);
    history.replaceState(null,'','#'+next.toLowerCase());
  }
  useEffect(()=>{
    const changeView=()=>showScreen(viewFromURL());
    window.addEventListener('hashchange',changeView);
    return ()=>window.removeEventListener('hashchange',changeView);
  },[]);
  const [color,tint]=useState('blue');
  const [focus,enlarge]=useState('');
  const [mobile,select]=useState(styles[0].id);
  function chooseStudy(value) {
    const url=new URL(location.href);
    const modes=value==='charcoal';
    if(modes) url.searchParams.set('style','charcoal');
    else url.searchParams.delete('style');
    history.replaceState(null,'',url);
    enlarge('');
    select(modes?'light':'coal');
    compare(modes);
  }
  const [current,change]=useState(0);
  const sample=lib.items.find(item=>item.id===current) ?? lib.items[0];
  const study=useAnalysis(sample,screen==='Analysis',!!prefs.page);
  useLayoutEffect(()=>{
    if(requested==='Explore'&&sample)return study.open(false);
    if(requested!=='Variations')return;
    const italian=lib.items.find(item=>item.id===0);
    if(!italian)return;
    const example=exampleVariations(italian);
    change(italian.id);
    study.setLine({frames:example.frames,step:1,variation:false,expanded:true});
    if(!italian.lines)lib.update({...italian,lines:example.lines});
  },[requested]);
  useEffect(()=>{
    const onKey=e=>{
      if(prefs.page){
        if(e.key==='Escape')prefs.close();
        return;
      }
      if(e.key==='Escape' && lib.pane){
        if(lib.pane==='review')goBackInReview(lib);
        else lib.close();
        return;
      }
      if(e.key==='Escape') enlarge('');
    };
    window.addEventListener('keydown',onKey);
    return ()=>window.removeEventListener('keydown',onKey);
  },[lib.pane,lib.photo,prefs.page]);
  function choose(p){
    change(p.id);setScreen('Chat');
  }
  function open(variation){
    study.open(variation);setScreen('Analysis');
  }
  const heading={
    Chat:{title:sample?.name,back:()=>setScreen('Positions'),backName:prefs.t('Back to positions')},
    Positions:photoScreen?photoHeading(lib,prefs.language):{title:prefs.t('Positions')},
    Pieces:{title:'Piece set',sub:'Light and dark squares',back:()=>setScreen(sample?'Chat':'Positions')},
    Analysis:{title:sample?.name,back:()=>setScreen('Chat'),backName:prefs.t('Close board')}
  }[screen];
  return <div className={'studio '+(focus&&screen!=='Loading'?'solo':'')} data-color={color}>
    <header className="toolbar">
      <div className="brand">
        <h1><Mark/>Linares</h1>
        {screen==='Loading'?<div className="load-themes" role="group" aria-label="Appearance">
          <button aria-pressed={!night} title="Light" aria-label="Light" onClick={()=>setNight(false)}><Sun/></button>
          <button aria-pressed={night} title="Dark" aria-label="Dark" onClick={()=>setNight(true)}><Moon/></button>
        </div>:<label className="study-picker">
          <select aria-label="Compare designs" value={charcoal?'charcoal':'all'} onChange={e=>chooseStudy(e.target.value)}>
            <option value="all">All studies</option>
            <option value="charcoal">Charcoal</option>
          </select>
          <ChevronDown/>
        </label>}
      </div>
      <nav className="tabs" aria-label="Screen">
        {views.map(([name,Icon])=><button key={name} disabled={!sample&&(name==='Chat'||name==='Analysis')} onClick={()=>setScreen(name)} aria-pressed={screen===name}><Icon/>{name}</button>)}
      </nav>
      {screen==='Loading'?<div className="playback" role="group" aria-label="Loading animation">
        <Action name={paused?'Play':'Pause'} icon={paused?Play:Pause} onClick={()=>pause(!paused)}/>
        <button onClick={()=>replayLoading(requested)}><RotateCcw/>Replay</button>
      </div>:<div className="colors" role="group" aria-label="Board color">
        Board
        {['blue','green'].map(name=><button aria-pressed={name===color} aria-label={name+' squares'} key={name} onClick={()=>tint(name)} title={name+' squares'}><span className={name}/></button>)}
      </div>}
    </header>
    {screen==='Loading'?<LoadingStudies page={requested} navigate={setScreen} dark={night} setNight={setNight}
      paused={paused} replay={replay} shuffled={shuffled} label={prefs.t('Opening')}/>:<>
    <nav className="compact" aria-label={charcoal?'Appearance':'Art style'}>
      {styles.map(({id,name,icon:Icon})=><button key={id} aria-pressed={(focus||mobile)===id} onClick={()=>{select(id); if(focus)enlarge(id)}}>{Icon && <Icon/>}{name}</button>)}
    </nav>
    <main>
      {styles.map(({id,name,medium=id,theme='',icon:Icon},i)=>
        <section key={id} className={['trial',medium,theme,(focus||mobile)===id?'chosen':''].join(' ')} aria-label={name}>
          <div className="caption">
            {Icon ? <Icon/> : <span>0{i+1}</span>}<h2>{name}</h2>
            <Action name={focus?'Compare all':'Enlarge '+name} icon={focus?Minimize2:Maximize2} onClick={()=>{enlarge(focus?'':id);select(id)}}/>
          </div>
          <div className={'phone '+(photoScreen?'photo-screen '+lib.pane:screen.toLowerCase())}>
            <div className="phone-content" inert={!!prefs.page}>
              <Header medium={medium} {...heading} prefs={screen==='Pieces'?null:prefs} blocked={!photoScreen&&!!lib.pane}/>
              {screen==='Chat' && <Chat {...{medium,color,sample,open,lib}}/>}
              {screen==='Analysis' && <Analysis {...{medium,color,sample,study,lib,Line}}/>}
              {screen==='Positions' && (photoScreen?<PhotoFlow {...{medium,color,lib}} language={prefs.language}/>:<Library {...{medium,color,lib,choose,Line}}/>)}
              {screen==='Pieces' && <Specimens {...{medium,color,dark}} switchSide={()=>setDark(!dark)}/>}
            </div>
            {prefs.page && <Preferences {...{prefs,medium,color,tint}}/>}
          </div>
        </section>)}
    </main>
    </>}
  </div>;
}
createRoot(document.getElementById('root')).render(<App/>);
