import React from 'react';
import { positions } from './positions.js';
import { photos } from './photo.js';

export { SourceIcon } from '../../src/art/Sketches.tsx';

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
