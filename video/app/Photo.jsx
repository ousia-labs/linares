import React, { useLayoutEffect, useRef } from 'react';
import { ChevronRight, Eraser, RotateCw, Undo2, X, Grid3X3, Pencil, Check, Plus } from 'lucide-react';
import { NAMES, PIECES } from '../../src/board/board.ts';
import { rotatePhoto, possibleCastling, possibleEnPassant, squareIndex, squareName } from '../../src/board/recognition.ts';
import { photos, questions, readPosition, photoPosition, rookSquares, reviewSteps, goBackInReview } from './photo.js';
import { reviewText } from './reviewText.js';
import { paintBoard } from './board.js';
import { pieceImage } from './pieces.js';
import { PieceButton, PieceArt } from './Setup.jsx';
import { fitPhone } from './Sheet.jsx';
import './photo.css';

const strings={
  en:['Show photo','Show board','Tap a square to correct it.','What’s on {square}?','Empty','None'],
  es:['Ver foto','Ver tablero','Toca una casilla para corregirla.','¿Qué hay en {square}?','Vacía','Ninguno'],
  ca:['Mostra la foto','Mostra el tauler','Toca una casella per corregir-la.','Què hi ha a {square}?','Buida','Cap'],
  de:['Foto ansehen','Brett ansehen','Tippe zum Korrigieren auf ein Feld.','Was steht auf {square}?','Leer','Keine'],
  fr:['Voir la photo','Voir l’échiquier','Touchez une case pour la corriger.','Quelle pièce en {square} ?','Vide','Aucun'],
  it:['Vedi foto','Vedi scacchiera','Tocca una casa per correggerla.','Cosa c’è in {square}?','Vuota','Nessuno'],
  pt:['Ver foto','Ver tabuleiro','Toca numa casa para a corrigir.','O que está em {square}?','Vazia','Nenhum']
};
export function photoHeading(lib,language){
  if(lib.pane==='processing')return {title:'',back:lib.close};
  const {step,original}=lib.photo;
  const copy=reviewText[language];
  const sub={turn:strings[language][2],castling:possibleCastling(lib.photo.board.squares).length===1?null:copy.tap,
    confirm:copy.check};
  return {title:lib.t('Review position'),back:()=>goBackInReview(lib),
    sub:original?lib.t('Imported chess position'):sub[step]};
}

function Reading({lib}){
  return <div className="reading" ref={fitPhone}>
    <div className="scan-print">
      <img src={photos[lib.photo.index]} alt={lib.t('Imported chess position')}/>
    </div>
    <div className="scan-mark" role="status" aria-label={lib.t('Recognizing position')}><i/><i/><i/></div>
  </div>;
}

const asPiece=p=>p==='.'||p==='?'?null:{type:p.toLowerCase(),color:p===p.toUpperCase()?'w':'b'};
// Map the selected square back to the original image, undoing the user's
// quarter turns first. All four samples share the same camera and board corners.
function PhotoCircle({index,angle}){
  let col=index%8,row=Math.floor(index/8);
  for(let i=0;i<angle;i+=90)[col,row]=[row,7-col];
  const u=(col+.5)/8,v=(row+.5)/8;
  const depth=v/(1+.19*(1-v));
  const x=(153+649*u)*(1-depth)+(63+774*u)*depth;
  const y=(106+26*u)*(1-depth)+(751+37*u)*depth-17;
  return <svg viewBox="0 0 928 928" fill="none" stroke="#ffe38d" strokeLinecap="round" aria-hidden="true">
    <g transform={'translate('+x+' '+y+') scale('+(.85+.16*depth)+')'}>
      <path d="M27 -41C-14 -64 -54 -29 -48 7S-5 66 29 38 57 -22 22 -41" strokeWidth="7"/>
      <path d="M42 25C21 67 -43 55 -51 7S-5 -64 39 -30" strokeWidth="3"/>
    </g>
  </svg>;
}

const castleName={K:'White can still castle kingside',Q:'White can still castle queenside',
  k:'Black can still castle kingside',q:'Black can still castle queenside'};

function RookChoices({lib}){
  const {photo,changePhoto,t}=lib;
  const {board,castling}=photo;
  const rights=possibleCastling(board.squares);
  const single=rights.length===1;
  return <div className="rook-choices" role="group" aria-label={t('Castling')}>
    {rights.map(right=>{
      const square=rookSquares[right];
      const index=squareIndex(square);
      const cell=board.orientation==='black'?63-index:index;
      const on=castling.includes(right);
      return <button key={right} data-square={square} disabled={single} aria-pressed={single?undefined:on} className={cell%8===7?'right-corner':''}
        aria-label={t(castleName[right])} aria-description={square}
        style={{gridColumn:cell%8+1,gridRow:Math.floor(cell/8)+1}}
        onClick={()=>changePhoto({castling:on?castling.replace(right,''):castling+right})}>
        <svg className="rook-ring" viewBox="0 0 52 52" fill="none" strokeLinecap="round" aria-hidden="true">
          <path d="M37 4C24 -2 2 4 2 26S27 56 42 44 49 6 30 3" strokeWidth="3.3"/>
          <path d="M45 42C35 53 6 51 3 32S9 0 29 2Q43 3 48 14" strokeWidth="1.3"/>
        </svg>
        {!single&&<span aria-hidden="true">{on?<Check/>:<Plus/>}</span>}
      </button>;
    })}
  </div>;
}

function ReviewBoard({lib,color,medium,correct,language}){
  const {photo,changePhoto,t}=lib;
  const {board,selected,original}=photo;
  const {squares,orientation,angle}=board;
  const canvas=useRef(null),drag=useRef(null),ghost=useRef(null);
  const reverse=orientation==='black';
  const indexAt=i=>reverse?63-i:i;
  useLayoutEffect(()=>{
    const pieces=squares.map(asPiece);
    if(reverse)pieces.reverse();
    paintBoard(canvas.current,{squares:pieces,medium,color});
  },[squares,medium,color,reverse]);
  function down(e,index){
    if(!e.isPrimary||e.button!==0)return;
    const piece=asPiece(squares[index]);
    if(!piece)return;
    const rect=e.currentTarget.parentElement.getBoundingClientRect();
    drag.current={index,rect,piece,x:e.clientX,y:e.clientY,moved:false};
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e){
    const d=drag.current;
    if(!d||!e.isPrimary)return;
    const node=ghost.current;
    if(!d.moved){
      if(Math.hypot(d.x-e.clientX,d.y-e.clientY)<7)return;
      d.moved=true;
      const ctx=node.getContext('2d');
      ctx.clearRect(0,0,144,144);
      ctx.drawImage(pieceImage(d.piece.type,d.piece.color,medium),0,0,144,144);
      node.hidden=false;
    }
    node.style.left=e.clientX-d.rect.left+'px';
    node.style.top=e.clientY-d.rect.top+'px';
  }
  function end(e){
    const d=drag.current;
    if(!d||!e.isPrimary)return;
    ghost.current.hidden=true;
    if(e.type==='pointercancel'){drag.current=null;return}
    if(!d.moved)return;
    const file=Math.floor((e.clientX-d.rect.left)*8/d.rect.width);
    const row=Math.floor((e.clientY-d.rect.top)*8/d.rect.height);
    const dest=file<0||file>7||row<0||row>7?-1:indexAt(row*8+file);
    if(dest===d.index)return;
    const next=[...squares];
    if(dest>=0)next[dest]=squares[d.index];
    next[d.index]='.';
    correct({...board,squares:next});
  }
  const labels=s=>[...s].map(x=><i key={x}>{x}</i>);
  return <div className={'diagram detected'+(original?' comparing':'')}>
    <div className="ranks">{labels(reverse?'12345678':'87654321')}</div>
    <div className="review-grid">
      <span className="board-art"><canvas ref={canvas} width="960" height="960" aria-hidden="true"/></span>
      {original?<button className="photo-layer" aria-label={strings[language][1]} onClick={()=>changePhoto({original:false})}>
        <span style={{transform:'rotate('+angle+'deg)'}}>
          <img src={photos[photo.index]} alt={t('Imported chess position')}/>
          {selected>=0&&<PhotoCircle index={indexAt(selected)} angle={angle}/>}
        </span>
      </button>:photo.step==='castling'?<RookChoices lib={lib}/>:
        photo.step==='turn'&&<div className="setup-squares" role="group" aria-label={t('Review position')}>
        {squares.map((_,i)=>{
          const index=indexAt(i),square=squareName(index),unknown=squares[index]==='?';
          const piece=asPiece(squares[index]);
          return <button key={square} data-square={square} aria-pressed={selected===index}
            aria-label={t(unknown?'Uncertain square {square}':'Square {square}',{square})}
            aria-description={piece?t((piece.color==='w'?'White ':'Black ')+NAMES[piece.type.toUpperCase()]):unknown?undefined:strings[language][4]}
            onPointerDown={e=>{drag.current=null;down(e,index)}} onPointerMove={move}
            onPointerUp={end} onPointerCancel={end}
            onClick={e=>{
              if(!drag.current?.moved||!e.detail)changePhoto({selected:index});
              drag.current=null;
            }}>
            {unknown&&<span className="unsure" aria-hidden="true">?</span>}
          </button>;
        })}
      </div>}
      <canvas hidden className="drag-piece" width="144" height="144" ref={ghost}/>
    </div>
    <div className="files">{labels(reverse?'hgfedcba':'abcdefgh')}</div>
  </div>;
}

function PiecePicker({lib,medium,correct,language}){
  const {t,photo,changePhoto}=lib;
  const {selected,board}=photo;
  const here=board.squares[selected];
  const remove=t(here==='?'?'Mark square empty':'Remove piece');
  function put(piece){
    const squares=[...board.squares];
    squares[selected]=piece;
    correct({...board,squares});
  }
  return <div className="correction" role="group" aria-label={t('Correct piece')}>
    <div className="correction-title">
      <strong>{strings[language][3].replace('{square}',squareName(selected))}</strong>
      <button className="icon" aria-label={t('Close piece picker')} onClick={()=>changePhoto({selected:-1})}><X/></button>
    </div>
    <div className="brushes">
      {PIECES.map(piece=>{
        const value=piece[0]==='w'?piece[1]:piece[1].toLowerCase();
        return <PieceButton {...{piece,medium,t}} key={piece} selected={here===value} onClick={()=>put(value)}/>;
      })}
      <button className="erase" onClick={()=>put('.')} aria-label={remove} title={remove}><Eraser/>{strings[language][4]}</button>
    </div>
  </div>;
}

function PhotoDetails({lib,medium,language}){
  const {t,photo,changePhoto}=lib;
  const {step,turn,castling,last,board}=photo;
  const copy=reviewText[language];
  const rights=possibleCastling(board.squares);
  const moves=possibleEnPassant(board.squares,turn);
  const selected=rights.filter(r=>castling.includes(r));
  const go=step=>changePhoto({step,original:false,error:'',revising:true});
  function advance(answer){
    const updated={...photo,...answer};
    const steps=reviewSteps(updated);
    // Editing a summary row only reopens a dependent question if it changed.
    const next=photo.revising
      ? (steps.includes('last')&&updated.last===null?'last':'confirm')
      : steps[steps.indexOf(step)+1];
    changePhoto({...answer,original:false,error:'',step:next,revising:false});
  }
  function chooseTurn(side){
    // Validate the pieces before asking about special moves.
    const {error}=readPosition({board,turn:side,castling:'',last:'-'});
    if(error)return changePhoto({error,original:false});
    advance({turn:side,last:side===turn?last:null,castling:turn?castling:rights.join('')});
  }
  if(step==='turn')return <div className="photo-details" role="group" aria-label={t('Side to move')}>
    <h3 aria-live="polite">{copy.turn}</h3>
    <div className="turn-choices">
      {['w','b'].map(side=><button key={side} aria-pressed={turn===side}
        aria-label={t(side==='w'?'White to move':'Black to move')} onClick={()=>chooseTurn(side)}>
        <PieceArt piece={side+'K'} medium={medium}/>{t(side==='w'?'White':'Black')}
      </button>)}
    </div>
    {photo.error&&<div role="alert" className="tag-error">{t(photo.error)}</div>}
  </div>;

  if(step==='castling'){
    const single=rights.length===1;
    const all=selected.length===rights.length;
    return <div className="photo-details">
      <h3 aria-live="polite">{single?copy.single:copy.castle}</h3>
      <p>{copy.rule}</p>
      <div className="castle-actions">
        <button onClick={()=>advance({castling:''})}>{single?copy.no:copy.none}</button>
        {single?<button className="cta" onClick={()=>advance({castling:rights[0]})}>{copy.yes}</button>:
        selected.length?<button className="cta" onClick={()=>advance({castling:selected.join('')})}>
          {all?copy.all:copy.keep+' ('+selected.length+')'}
        </button>:<button className="restore-rights" onClick={()=>changePhoto({castling:rights.join(''),original:false})}>{copy.select}</button>}
      </div>
    </div>;
  }
  if(step==='last')return <div className="photo-details">
    <h3 aria-live="polite">{copy.last}</h3>
    <div className="last-choices">
      {moves.map(m=><button key={m.target} aria-pressed={last===m.target}
        onClick={()=>advance({last:m.target})}>{m.move}</button>)}
      <button aria-pressed={last==='-'} onClick={()=>advance({last:'-'})}>{t('None of these moves')}</button>
    </div>
  </div>;

  const {fen,error}=readPosition(photo);
  return <div className="photo-details review-summary">
    <button className="photo-row" onClick={()=>go('turn')}>
      {t('Side to move')}<span className="turn"><i className={turn==='w'?'white':'black'}/>{t(turn==='w'?'White':'Black')}</span><ChevronRight/>
    </button>
    {!!rights.length&&<button className="photo-row" onClick={()=>go('castling')}>
      {t('Castling')}<span className="rights-summary">{selected.length?selected.map(right=>
        <span key={right} className="turn" aria-label={t(castleName[right])}>
          <i className={right===right.toUpperCase()?'white':'black'}/>{rookSquares[right]}
        </span>
      ):strings[language][5]}</span><ChevronRight/>
    </button>}
    {!!moves.length&&<button className="photo-row" onClick={()=>go('last')}>
      {t('Last move')}<span>{moves.find(m=>m.target===last)?.move??strings[language][5]}</span><ChevronRight/>
    </button>}
    {error&&<div role="alert" className="tag-error">{t(error)}</div>}
    <button className="cta" disabled={!fen} onClick={()=>lib.review(photoPosition(photo,fen))}>{copy.confirm}</button>
  </div>;
}

export function PhotoFlow({lib,medium,color,language}){
  const {t,photo,changePhoto}=lib;
  const {board,past,original,selected,step}=photo;
  if(lib.pane==='processing')return <Reading lib={lib}/>;
  function correct(next,undo=false){
    changePhoto({...questions,board:next,original:false,selected:-1,past:undo?past.slice(0,-1):[...past,board]});
  }
  const unresolved=board.squares.includes('?');
  return <div className="photo-body" ref={fitPhone}>
    <ReviewBoard {...{lib,medium,color,correct,language}}/>
    <div className="photo-tools">
      <button className="compare-photo" onClick={()=>changePhoto({original:!original})}>
        {original?<Grid3X3/>:<img src={photos[photo.index]} alt=""/>}{strings[language][original?1:0]}
      </button>
      {step==='turn'?<>
        <button className="icon" aria-label={t('Undo correction')} title={t('Undo correction')} disabled={!past.length||original}
          onClick={()=>correct(past.at(-1),true)}><Undo2/></button>
        <button className="icon" aria-label={t('Rotate position 90 degrees')} title={t('Rotate position 90 degrees')} disabled={original}
          onClick={()=>correct({...rotatePhoto(board),angle:(board.angle+90)%360})}><RotateCw/></button>
      </>:<button className="edit-photo-board" onClick={()=>changePhoto({step:'turn',original:false,revising:step==='confirm'})}>
        <Pencil/>{reviewText[language].edit}
      </button>}
    </div>
    {selected>=0?<PiecePicker {...{lib,medium,correct,language}}/>:unresolved?
      <p className="photo-help" role="status">{t('Tap each ? to choose a piece or mark the square empty.')}</p>:
      <PhotoDetails {...{lib,medium,language}}/>}
  </div>;
}
