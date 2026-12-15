import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Drawing, Tick } from '../../src/art/Sketches.tsx';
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
