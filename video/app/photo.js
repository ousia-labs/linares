import { Chess } from 'chess.js';
import { photoBoard, squareIndex, reviewedFen, possibleCastling, possibleEnPassant } from '../../src/board/recognition.ts';
import { positions } from './positions.js';

export const photos=[
  new URL('./sample-0.jpg',import.meta.url).href,
  new URL('./sample-1.jpg',import.meta.url).href,
  new URL('./sample-2.jpg',import.meta.url).href,
  new URL('./sample-3.jpg',import.meta.url).href
];

export const questions={step:'turn',turn:null,castling:'',last:null,error:'',revising:false};
export const rookSquares={K:'h1',Q:'a1',k:'h8',q:'a8'};

// The photo determines which questions are relevant, never the move history.
export function reviewSteps({board,turn}){
  const steps=['turn'];
  if(possibleCastling(board.squares).length)steps.push('castling');
  if(possibleEnPassant(board.squares,turn).length)steps.push('last');
  return [...steps,'confirm'];
}

export function goBackInReview(lib){
  const {photo,changePhoto}=lib;
  if(photo.original)return changePhoto({original:false});
  if(photo.selected>=0)return changePhoto({selected:-1});
  const steps=reviewSteps(photo);
  const previous=steps[steps.indexOf(photo.step)-1];
  if(previous)return changePhoto({step:previous,revising:false});
  lib.close();
}

export function samplePhoto(index=0,previewCastling=false){
  const sample=positions[index];
  const squares=new Chess(sample.frames[0].fen).board().flat()
    .map(p=>!p?'.':p.color==='w'?p.type.toUpperCase():p.type);
  // Only the camera example has an ambiguous piece. The photo keeps the original knight.
  if(index===0&&!previewCastling)squares[squareIndex('f3')]='?';
  if(sample.side==='b')squares.reverse();
  const board={...photoBoard(squares),angle:0};
  const answers=previewCastling?{step:'castling',turn:sample.side,castling:possibleCastling(board.squares).join('')}:{};
  return {index,board,past:[],selected:board.squares.indexOf('?'),original:false,...questions,...answers};
}

export function readPosition({board,turn,castling,last}){
  try {
    const fen=reviewedFen(board.squares,turn,castling,last);
    const game=new Chess(fen);
    const otherKing=game.findPiece({type:'k',color:turn==='w'?'b':'w'})[0];
    if(game.isAttacked(otherKing,turn))return {error:'Only the side to move can be in check.'};
    return {fen};
  }catch(error){return {error:error.message}}
}

export function photoPosition({index,board},fen){
  const side=board.orientation==='white'?'w':'b';
  const sample=positions[index];
  // Recognition can't recover move counters. Keep the sample line only if
  // the placement, turn and special move rights still match its starting point.
  const key=f=>f.split(' ').slice(0,4).join(' ');
  if(key(fen)===key(sample.frames[0].fen)){
    const frames=[{fen},...sample.frames.slice(1)];
    return {...sample,frames,side};
  }
  return {name:'Untitled position',side,frames:[{fen}],cp:[]};
}
