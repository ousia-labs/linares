import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { languageNames, translator } from '../../src/i18n.ts';
import { paintBoard } from './board.js';
import { Sheet } from './Sheet.jsx';
import './settings.css';

// These choices only simulate the native account and model picker.
const models=['GPT-5','GPT-5 mini','GPT-5 nano'];
// Only the extra labels introduced by the study live here.
const extra={
  es:{Connect:'Conectar',Disconnect:'Desconectar',Positions:'Posiciones','Edit position':'Editar posición','Save position':'Guardar posición'},
  ca:{Connect:'Connecta',Disconnect:'Desconnecta',Positions:'Posicions','Edit position':'Edita la posició','Save position':'Desa la posició'},
  de:{Connect:'Verbinden',Disconnect:'Trennen',Positions:'Stellungen','Edit position':'Stellung bearbeiten','Save position':'Stellung speichern'},
  fr:{Connect:'Connecter',Disconnect:'Déconnecter',Positions:'Positions','Edit position':'Modifier la position','Save position':'Enregistrer la position'},
  it:{Connect:'Connetti',Disconnect:'Disconnetti',Positions:'Posizioni','Edit position':'Modifica posizione','Save position':'Salva posizione'},
  pt:{Connect:'Ligar',Disconnect:'Desligar',Positions:'Posições','Edit position':'Editar posição','Save position':'Guardar posição'}
};

export function usePreferences(){
  const [page,show]=useState(()=>location.hash==='#settings'?'Settings':null);
  const [language,setLanguage]=useState('en');
  const [model,setModel]=useState(models[0]);
  const [connected,setConnected]=useState(true);
  const opener=useRef(null);
  function open(e){
    opener.current=e.currentTarget;
    show('Settings');
  }
  function close(){
    if(location.hash==='#settings')history.replaceState(null,'','#positions');
    show(null);
  }
  useEffect(()=>{
    const navigate=()=>show(location.hash==='#settings'?'Settings':null);
    window.addEventListener('hashchange',navigate);
    return ()=>window.removeEventListener('hashchange',navigate);
  },[]);
  useEffect(()=>{
    if(!page&&opener.current){
      if(opener.current.isConnected&&document.activeElement===document.body)opener.current.focus({preventScroll:true});
      opener.current=null;
    }
  },[page]);
  const translate=translator(language);
  const t=(key,values)=>extra[language]?.[key]??translate(key,values);
  return {page,show,open,close,opener,language,setLanguage,model,setModel,connected,setConnected,t};
}

// The two swatches show the very same pieces on the same squares.
const fragment=[
  null,{type:'n',color:'b'},null,null,{type:'p',color:'b'},
  null,null,{type:'p',color:'b'},null,null,
  {type:'p',color:'w'},null,null,{type:'n',color:'w'},null
];

function Tick(){
  return <svg viewBox="0 0 28 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="pencil-tick">
    <path d="M3 12.5Q8 16 10 20Q16 10 25 3" strokeWidth="2.7"/>
    <path d="M4.5 11.6l5.1 6.1Q17 8 24.2 2M8 16l2.4 4.8 4-6.3" strokeWidth="1.1"/>
  </svg>;
}

function Swatch({medium,value,name,label,selected,tint}){
  const ref=useRef(null);
  useLayoutEffect(()=>{
    paintBoard(ref.current,{squares:fragment,medium,color:value,columns:5});
  },[medium,value]);
  return <label className="swatch">
    <input type="radio" name={name} aria-label={label} checked={selected} onChange={()=>tint(value)}/>
    <span className="board-art"><canvas ref={ref} width="600" height="360" aria-hidden="true"/></span>
    <span className="swatch-name">{selected&&<Tick/>}{label}</span>
  </label>;
}

const drawings={
  Language:<g transform="rotate(15 29 28)">
    <path d="M29 7C5 6 1 43 23 48C56 55 60 8 29 7Z"/>
    <path d="M29 7C17 8 14 43 29 48C41 45 45 11 29 7ZM9 26Q22 32 50 26M14 15Q29 22 46 15M13 39Q27 34 47 39M29 8Q28 25 29 48"/>
    <path d="M42 13C59 37 34 52 24 47L33 45L30 47L40 42L35 45L43 38L39 40L46 32L42 34L48 25L45 28L46 20" fill="var(--wash)" fillOpacity=".37" strokeWidth="1.3"/>
    <path d="M10 24Q14 8 32 8M16 40Q30 34 46 40" strokeWidth="1"/>
  </g>,
  Model:<g transform="rotate(-5 30 30)">
    <path d="M22 33Q17 45 41 44L51 51L49 41Q55 39 54 29Q54 18 42 21Z" fill="var(--wash)" fillOpacity=".31"/>
    <path d="M17 37L7 43L10 33Q3 30 5 19Q7 7 24 7C41 7 46 13 44 24Q43 38 17 37Z" fill="var(--paper)"/>
    <path d="M14 18Q24 17 36 18M14 25Q22 25 29 24" stroke="var(--accent)" strokeWidth="2.9"/>
    <path d="M24 39L28 37L26 40L34 36L31 42L41 34L36 42L45 31L42 38L51 27L47 36L52 32M9 35L7 40M9 13Q21 3 39 12" strokeWidth="1.2"/>
  </g>,
  ChatGPT:<g transform="rotate(-4 30 29)">
    <path d="M30 7C43 7 42 26 30 27C18 27 16 7 30 7ZM9 47Q11 31 29 31Q47 31 50 48Q26 51 9 47Z"/>
    <path d="M14 44Q15 36 25 34M21 15Q21 8 31 8M11 49Q32 52 51 48" strokeWidth="1"/>
    <path d="M35 10Q41 21 29 26L37 19L32 21M34 32Q46 33 49 47L31 48L42 43L33 45L41 39L35 41L39 36L35 38Z" strokeWidth="1.3" fill="var(--wash)" fillOpacity=".32"/>
  </g>
};

function Drawing({type}){
  return <svg viewBox="0 0 60 56" className="preference-art" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.35" strokeLinecap="round" strokeLinejoin="round">
    <g transform="translate(-.9 .95)" opacity=".38" strokeWidth="1.3">{drawings[type]}</g>
    {drawings[type]}
  </svg>;
}

export function Preferences({prefs,medium,color,tint}){
  const {t,page,show,opener,close,model,setModel,language,setLanguage,connected,setConnected}=prefs;
  const group=useId();
  const back=()=>show('Settings');
  const home=page==='Settings';
  const languages=page==='Language';
  const options=languages?Object.entries(languageNames):models.map(name=>[name,name]);
  const choose=value=>{
    if(languages)setLanguage(value);
    else setModel(value);
    back();
  };
  const action=t(connected?'Disconnect ChatGPT':'Connect ChatGPT');
  return <Sheet pane={'preferences '+page.toLowerCase()} title={t(page)} closeLabel={t('Close')} backLabel={t('Back to settings')}
    close={close} back={home?null:back} opener={opener}>
    {home?<div lang={language}>
      <fieldset className="swatches">
        <legend>{t('Board colour')}</legend>
        {['Green','Blue'].map(label=>
          <Swatch key={label} medium={medium} value={label.toLowerCase()} name={group} label={t(label)}
            selected={color===label.toLowerCase()} tint={tint}/>
        )}
      </fieldset>
      {[['Language',languageNames[language]],['Model',connected?model:t('Choose model')]].map(([key,value])=>
        <button key={key} className="preference-row" disabled={key==='Model'&&!connected}
          aria-label={t(key)+': '+value} onClick={()=>show(key)}>
          <Drawing type={key}/><span>{t(key)}</span><span className="preference-value">{value}</span><ChevronRight/>
        </button>
      )}
      <div className="preference-row connection">
        <Drawing type="ChatGPT"/>
        <div>{connected?<>ChatGPT<small>demo@example.com</small></>:t('ChatGPT not connected')}</div>
        <button aria-label={action} title={action} onClick={()=>setConnected(!connected)}>{t(connected?'Disconnect':'Connect')}</button>
      </div>
    </div>:<div className="preference-options" role="radiogroup" aria-label={t(page)}>
      {options.map(([value,name])=>{
        const active=value===(languages?language:model);
        return <label key={value} className="preference-row">
          <input type="radio" name={group} checked={active} onChange={()=>choose(value)} onClick={active?back:undefined}/>
          <span lang={languages?value:undefined}>{name}</span>{active&&<Tick/>}
        </label>;
      })}
    </div>}
  </Sheet>;
}
