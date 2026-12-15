import { Chess } from 'chess.js';

// The three studies always show the same legal position and sample conversation.
// cp is a snapshot from Linares's embedded Arasan at 750 ms per position,
// from White's perspective, beginning with the initial diagram.
const examples = [
  {
    name: 'Italian Game',
    setup: 'e4 e5 Nf3 Nc6 Bc4 Bc5',
    question: 'How do I take the center?',
    answer: 'Play **c3** to prepare **d4**. After {line} your pawns stand side by side on d4 and e4.',
    followUp: 'Watch the c-pawn in {line}. It supports d4, then recaptures there when Black takes.',
    moves: 'c3 Nf6 d4 exd4 cxd4', cp: [39,43,42,26,0,0]
  },
  {
    name: 'Sicilian Defense',
    setup: 'e4 c5 Nf3',
    question: 'Where should my knight go?',
    answer: 'Try **Nc6**. After {line} your knight on c6 attacks White’s knight on d4.',
    followUp: 'Both the c-pawn and the knight attack **d4**. In {line} you trade the pawn and keep the pressure.',
    moves: 'Nc6 d4 cxd4 Nxd4', cp: [61,64,55,42,34]
  },
  {
    name: 'Queen’s Gambit',
    setup: 'd4 d5 c4',
    question: 'Do I have to take the pawn?',
    answer: 'No. Try {line}. Your e-pawn protects **d5** and frees the bishop on f8.',
    followUp: 'After {line} the bishop on c8 is still blocked. Later you can play **b6** to develop it on b7.',
    moves: 'e6 Nc3 Nf6 Bg5', cp: [51,51,53,39,32]
  },
  {
    name: 'Rook Endgame',
    fen: '8/6k1/8/2P5/3K4/8/7r/2R5 w - - 0 1',
    question: 'Should I push my passed pawn?',
    answer: 'Yes. Your rook guards the pawn from behind. In {line} your king steps out of check and protects c6.',
    followUp: 'After {line} your king guards c6. Once it steps off the c-file, your rook can support the pawn again.',
    moves: 'c6 Rd2+ Kc5', cp: [3116,3148,3137,3130]
  }
];

export const positions = examples.map(sample => {
  const chess = new Chess(sample.fen);
  if (sample.setup) sample.setup.split(' ').forEach(san=>chess.move(san));
  const side = chess.turn();
  const frames = [{fen:chess.fen()}];
  for (const san of sample.moves.split(' ')) {
    const number=chess.moveNumber();
    const prefix=chess.turn()==='w' ? number+'. ' : frames.length===1 ? number+'... ' : '';
    const {from,to} = chess.move(san);
    frames.push({fen:chess.fen(),label:prefix+san,from,to});
  }
  return {...sample,frames,side};
});
