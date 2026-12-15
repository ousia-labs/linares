import React from 'react';
import { positions } from './positions.js';
import { photos } from './photo.js';

// Ink drawings for the three ways into a position.
const drawings={
  camera:<g transform="rotate(-6 36 34)">
    <path d="M7 23 Q10 21 24 22 L29 14 43 14 47 21 62 22 Q66 22 65 29 L64 52 Q64 55 60 55 L9 54 Q6 54 7 47Z"/>
    <path d="M11 21L11 17 20 17 20 21 M8 29 L22 29 M49 29 L65 30 M8 49L22 49 M49 50 L64 50 M32 19 L40 19"/>
    <ellipse cx="36" cy="38" rx="14.8" ry="15.3"/>
    <path d="M45 32C39 23 25 27 25 38 C24 52 47 54 47 38 Q47 34 45 32Z" fill="var(--wash)" fillOpacity=".31"/>
    <path d="M30 37 Q30 33 35 32 M52 25 L57 25" strokeWidth="2.9"/>
    <path d="M42 35l-7 11 8-7-3 6 M54 47l8-14-6 14 6-9-3 9 3-4 M9 52l6-3-1 4 5-3 1 4 M9 56Q38 58 61 55" strokeWidth="1.1"/>
    <path d="M52 15l4-7 M57 18l7-5 M47 12l1-5" stroke="var(--accent)"/>
  </g>,
  library:<g transform="rotate(6 35 35)">
    <path d="M13 44L6 19 47 4 51 15 M8 23L45 9 M13 39L10 22" />
    <path d="M15 16L64 15 63 55 16 56Z M20 20L59 19 58 47 21 47Z"/>
    <path d="M22 44L32 32 40 39 48 28 58 40 58 47 22 47Z" fill="var(--wash)" fillOpacity=".38"/>
    <path d="M22 46l10-11-3 8 5-6-3 9 5-6-3 6 M40 47l8-16-3 12 5-9-3 12 5-9-3 10 5-7-2 7 4-6 M16 52l5-3-1 4 6-5 M19 58L60 57" strokeWidth="1"/>
    <circle cx="30" cy="26.4" r="3.1" fill="var(--accent)" stroke="var(--accent)"/>
  </g>,
  setup:<g transform="rotate(-5 35 35)">
    <path d="M7 48L23 22 64 23 54 52Z M7 48 L8 53 53 57 54 52 M54 56 L64 27 64 23 M16 35L59 36 M36 23L24 49 M50 23L39 49"/>
    <path fill="var(--wash)" stroke="none" fillOpacity=".87" d="M16 35L30 35 24 48 9 47Z M45 36L59 36 54 51 39 49Z M30 35L36 23 50 23 45 35Z"/>
    <path d="M24 37Q22 34 27 32Q32 29 32 23Q28 22 31 19C22 10 34 3 39 8Q46 12 40 19 Q43 22 39 23Q38 29 44 32Q49 34 46 37Q37 41 24 37Z" fill="var(--paper)"/>
    <path d="M30 20Q35 21 40 19 M32 23L39 23 M27 32Q35 34 44 32 M10 52L16 49 15 53 21 50 20 53 26 50 25 53 31 51 30 54 37 51 36 54 42 52 40 55 50 52" strokeWidth="1.25"/>
    <path d="M38 10L35 17 40 12 38 17 M37 24l-3 7 4-4-1 5 3-3 M26 36l14-1 M12 56L50 59" strokeWidth="1.1"/>
  </g>
};

export function SourceIcon({type}){
  return <svg viewBox="0 0 72 66" className="source-art" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
    <g transform="translate(-.6 .8)" opacity=".34" strokeWidth="1">{drawings[type]}</g>
    {drawings[type]}
  </svg>;
}

export function SourcePreview({lib}){
  if(lib.pane==='camera')return <div className="camera-sample">
    <div className="viewfinder"><img src={photos[0]} alt={lib.t('Imported chess position')}/></div>
    <p>Sample viewfinder</p>
    <button className="shutter" aria-label="Capture sample" onClick={()=>lib.startPhoto(0)}/>
  </div>;
  return <div className="sample-library">
    <p>Choose a sample board.</p>
    <div>{positions.map((p,i)=><button key={p.name} aria-label={'Use '+p.name} onClick={()=>lib.startPhoto(i)}>
      <img src={photos[i]} alt={p.name}/>
    </button>)}</div>
  </div>;
}
