import React, { useLayoutEffect, useRef } from 'react';
import { Chess } from 'chess.js';
import { paintBoard, drawHint } from './board.js';

const squareNumber = name => (8-Number(name[1]))*8+name.charCodeAt(0)-97;
export function Board({medium,color,sample,step=0,hint,mini=false,analysis=false,open,openLabel,draft,showTurn=true,children}) {
  const ref = useRef(null);
  const position=sample.frames[step];
  const cp=sample.cp[step];
  const score=(cp>0?'+':'')+(Math.round(cp/10)/10).toFixed(1);
  const flip=sample.side==='b';
  const turn=position.fen.includes(' w ')?'White':'Black';
  const orientation=(flip?'Black':'White')+' at the bottom';
  const frameSize=mini?448:1152;
  useLayoutEffect(()=>{
    const squares=(draft ?? new Chess(position.fen)).board().flat();
    if(flip) squares.reverse();
    const idx=s=>!s?-1:flip?63-squareNumber(s):squareNumber(s);
    paintBoard(ref.current,{squares,color,medium,from:idx(position.from),to:idx(position.to)});
    if(hint) drawHint(ref.current,idx(hint.from),idx(hint.to));
  },[medium,color,position,flip,hint,draft]);
  const board=<span className="board-art">
    <canvas ref={ref} width={frameSize} height={frameSize} role="img"
      aria-label={[sample.name,showTurn&&turn+' to move',orientation].filter(Boolean).join(', ')}/>
    {children}
  </span>;
  if(mini) return board;
  const coords=names=>[...(flip?names.split('').reverse():names)].map(x=><i key={x}>{x}</i>);
  return <div className={'diagram'+(analysis?' big':'')}>
    <div className="ranks">{coords('87654321')}</div>
    {open ? <button className="to-analysis" aria-label={openLabel} title={openLabel} onClick={open}>{board}</button> : board}
    <div className="files">{coords('abcdefgh')}</div>
    {analysis && cp!==undefined && <div className="eval" title={'Arasan · '+score} aria-label={'Sample evaluation '+score}>
       <div className={flip?'reversed':''} style={{'--value':(50-50*Math.tanh(cp/400))+'%'}}/>
       <b style={{fontSize:score.length>4?'2.9cqw':undefined}}>{score}</b>
    </div>}
  </div>;
}
