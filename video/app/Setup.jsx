import React, { useLayoutEffect, useRef } from 'react';
import { Chess, SQUARES } from 'chess.js';
import { ArrowDownUp, ClipboardPaste, Redo2, RotateCcw, Undo2, X } from 'lucide-react';
import { EMPTY, NAMES, PIECES, START, place, validFen } from '../../src/board/board.ts';
import { Board } from './Diagram.jsx';
import { pieceImage } from './pieces.js';
import { positions } from './positions.js';

const names={w:'White',b:'Black'};
const other=side=>side==='w'?'b':'w';
const flipped=[...SQUARES].reverse();
const emptyRanks=EMPTY.split(' ')[0];
const unselect={from:'',promotion:'',error:'',input:null};
const startAt=fen=>({history:[{fen}],index:0});
export const initialSetup=(editing=false)=>({
  ...unselect,line:startAt(START),draft:editing?startAt(START):null,side:'w',editing,brush:'wP'
});

function append(track,next){
  const {history,index}=track;
  if(history[index].fen===next.fen) return track;
  return {history:[...history.slice(0,index+1),next],index:index+1};
}

// Piece placement can be incomplete. Only playable positions go into the move history.
function checkPosition(value){
  const text=value.trim().replace(/\s+/g,' ');
  try {
    const fen=validFen(text);
    const game=new Chess(fen);
    const king=game.findPiece({color:other(game.turn()),type:'k'})[0];
    if(game.isAttacked(king,game.turn())) return {error:'Only the side to move can be in check.'};
    return {fen};
  } catch {
    return {error:'Check the FEN and paste all six fields.'};
  }
}

export function PieceArt({piece,medium}){
  const canvas=useRef(null);
  const side=piece[0], type=piece[1];
  useLayoutEffect(()=>{
    const ctx=canvas.current.getContext('2d');
    ctx.clearRect(0,0,120,120);
    ctx.drawImage(pieceImage(type.toLowerCase(),side,medium),0,0,120,120);
  },[medium,side,type]);
  return <canvas width="120" height="120" ref={canvas} aria-hidden="true"/>;
}

export function PieceButton({piece,medium,onClick,selected,promoting=false,t=text=>text}){
  const label=t((promoting?'Promote to':names[piece[0]])+' '+NAMES[piece[1]]);
  return <button aria-pressed={selected} aria-label={label} title={label} onClick={onClick}>
    <PieceArt piece={piece} medium={medium}/>
  </button>;
}

function Moves({history,index,jump}){
  const strip=useRef(null);
  const start=history.slice(0,index+1).findLastIndex(frame=>!frame.label);
  let end=index;
  while(history[end+1]?.label) end++;
  useLayoutEffect(()=>{
    const node=strip.current;
    const active=node?.querySelector('[aria-current]');
    if(active)node.scrollLeft=active.offsetLeft+(active.offsetWidth-node.clientWidth)/2;
  },[history,index]);
  if(start===end)return <p>Tap a piece, then its destination.</p>;
  return <nav className="played-moves" ref={strip} aria-label="Played moves">
    {history.slice(start,end+1).map((frame,i)=>
      <button key={i} aria-current={start+i===index?'step':undefined} onClick={()=>jump(start+i)}>{frame.label||'Start'}</button>
    )}
  </nav>;
}

export function Setup({lib,medium,color,Line}){
  const {setup,modify}=lib;
  const {line,draft,editing,side,from,promotion,brush,input,error}=setup;
  const track=editing?'draft':'line';
  const {history,index}=setup[track];
  const current=history[index];
  const draftFen=draft?.history[draft.index].fen;
  const unfinished=Boolean(draftFen && checkPosition(draftFen).error);
  const pasting=input!==null;
  const pasted=input?.trim()?checkPosition(input):null;
  const fen=pasted?.fen||current.fen;
  const empty=fen.startsWith(emptyRanks+' ');
  const game=new Chess(fen,{skipValidation:true});
  const turn=game.turn();
  const turnLabel=<><i className={names[turn].toLowerCase()}/>{lib.t(names[turn]+' to move')}</>;
  const moves=from?game.moves({square:from,verbose:true}):[];
  const position=from?{fen,from}:editing||pasting?{fen}:current;
  const sample={name:'Setup',side,frames:[position],cp:[]};
  const field=useRef(null);
  useLayoutEffect(()=>{
    // Only the phone where Paste FEN was tapped should take keyboard focus.
    if(pasting&&field.current.closest('.trial').contains(document.activeElement)) field.current.focus({preventScroll:true});
  },[pasting]);

  function switchMode(placing){
    if(placing===editing)return;
    if(placing){
      const resume=unfinished||draftFen===current.fen;
      modify({...unselect,editing:true,draft:resume?draft:startAt(current.fen)});
    }else{
      // Leaving a draft never blocks navigation. A complete edit counts as
      // one undoable change in Play, even if it took many taps to build.
      modify({...unselect,editing:false,line:unfinished?line:append(line,{fen:current.fen})});
    }
  }
  function record(next,changes={}){
    modify({...unselect,[track]:append(setup[track],next),...changes});
  }
  function jump(next){
    modify({...unselect,[track]:{history,index:next}});
  }
  function reset(){
    record({fen:START},editing?{brush:'wP'}:{});
  }
  function clear(){
    record({fen:EMPTY},{brush:'wK'});
  }
  function ready(){
    const problem=checkPosition(fen).error;
    if(problem){
      const missing=['w','b'].some(color=>!game.findPiece({color,type:'k'}).length);
      modify({error:missing?'Place a white king and a black king.':problem});
    }
    return !problem;
  }
  function play(square,choice){
    if(game.get(square)?.color===turn) return modify({...unselect,from:from===square?'':square});
    const move=moves.find(m=>m.to===square);
    if(!move)return modify(unselect);
    if(move.promotion&&!choice)return modify({promotion:square});
    const number=game.moveNumber();
    const prefix=turn==='w'?number+'. ':current.label?'':number+'… ';
    const played=game.move({from,to:square,promotion:choice});
    record({fen:game.fen(),from,to:square,label:prefix+played.san});
  }
  function paint(square){
    if(game.get(square)) return record({fen:place(fen,square,null)});
    if(brush[1]==='P' && /[18]$/.test(square)) return modify({error:'Pawns belong on ranks 2 through 7.'});
    const king=brush[1]==='K'?game.findPiece({color:brush[0],type:'k'})[0]:undefined;
    record({fen:place(fen,square,brush,king)});
  }
  function placementLabel(square){
    if(!editing)return;
    const piece=game.get(square);
    if(piece)return 'Remove '+names[piece.color].toLowerCase()+' '+NAMES[piece.type.toUpperCase()];
    return 'Place '+names[brush[0]].toLowerCase()+' '+NAMES[brush[1]];
  }
  function changeDraftTurn(){
    // Tapping twice restores the original position, including any en passant target.
    if(current.changedTurn) return jump(index-1);
    const fields=fen.split(' ');
    fields[1]=other(turn);
    fields[3]='-';
    record({fen:fields.join(' '),changedTurn:true});
  }
  function review(){
    if(!ready())return;
    const known=positions.find(p=>p.frames[0].fen===fen);
    lib.review(known?{...known,side}:{name:fen===START?'Starting position':'Untitled position',side,frames:[{fen}],cp:[]});
  }

  return <div className="setup-study">
    <div className="setup-modes" role="group" aria-label="Board mode">
      {['Play moves','Place pieces'].map((name,i)=>
        <button key={name} aria-label={name} aria-pressed={editing===!!i} disabled={pasting||!!promotion}
          aria-description={i===1 && unfinished?'Unfinished position kept here':undefined}
          onClick={()=>switchMode(!!i)}>
          {name}{i===1 && unfinished && <small>Draft</small>}{editing===!!i && <Line/>}
        </button>
      )}
    </div>
    <div className="setup-diagram" data-fen={fen}>
      <Board sample={sample} draft={game} medium={medium} color={color} mini showTurn={editing}/>
      <div className="setup-squares" inert={pasting||!!promotion}>
        {(side==='w'?SQUARES:flipped).map(square=>
          <button key={square} aria-label={'Square '+square} aria-pressed={editing?undefined:from===square}
            title={placementLabel(square)}
            className={moves.some(m=>m.to===square)?'legal':''} onClick={()=>editing?paint(square):play(square)}/>
        )}
      </div>
      {promotion && <div className="promotion" role="group" aria-label="Choose promotion">
        {['Q','R','B','N'].map(p=><PieceButton key={p} piece={turn+p} medium={medium} promoting onClick={()=>play(promotion,p.toLowerCase())}/>)}
        <button className="icon" aria-label="Cancel promotion" onClick={()=>modify(unselect)}><X/></button>
      </div>}
    </div>
    <div className="setup-controls" inert={!!promotion}>
      <button className="icon" aria-label="Flip board" title="Flip board" onClick={()=>modify({side:other(side)})}><ArrowDownUp/></button>
      {!editing && <button className="icon" aria-label="Starting position" title="Reset to starting position" disabled={pasting||fen===START} onClick={reset}><RotateCcw/></button>}
      <button className="icon" aria-label="Undo" title="Undo" disabled={!index||pasting} onClick={()=>jump(index-1)}><Undo2/></button>
      {editing && (pasting?
        <span className="turn" role="status">{turnLabel}</span>:
        <button className="turn" type="button" onClick={changeDraftTurn}>{turnLabel}</button>)}
      <button className="icon" aria-label="Redo" title="Redo" disabled={index===history.length-1||pasting} onClick={()=>jump(index+1)}><Redo2/></button>
      {editing && <button className="clear" aria-label={empty?'Reset to starting position':'Clear board'} disabled={pasting}
        onClick={empty?reset:clear}>{empty?'Reset':'Clear'}</button>}
    </div>
    <div className="setup-tools" inert={!!promotion}>
      {pasting?<textarea ref={field} aria-label="Position FEN" placeholder="Paste the FEN for your position" rows={3}
        spellCheck="false" autoCapitalize="none" autoCorrect="off" value={input} onChange={e=>modify({input:e.target.value})}/>
        :editing?<div className="brushes" role="group" aria-label="Piece palette">
          {PIECES.map(piece=><PieceButton key={piece} {...{piece,medium}} selected={brush===piece}
            onClick={()=>modify({brush:piece,error:''})}/>)}
        </div>:<Moves {...{history,index,jump}}/>}
    </div>
    {(error||pasted?.error) && <div role="alert" className="tag-error">{error||pasted.error}</div>}
    <div className="setup-footer" inert={!!promotion}>
      {pasting?<><button onClick={()=>modify(unselect)}>Cancel</button>
        <button className="cta" disabled={!pasted?.fen} onClick={()=>record({fen:pasted.fen})}>Load position</button></>
        :<><button onClick={()=>modify({...unselect,input:''})}><ClipboardPaste/>Paste FEN</button>
          <button className="cta" onClick={review}>Continue</button></>}
    </div>
  </div>;
}
