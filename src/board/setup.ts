import { Chess } from "chess.js";
import { validFen } from "./board";
import { possibleCastling, possibleEnPassant } from "./recognition";

export interface Frame {
  fen: string;
  requiresReview: boolean;
  changedTurn?: boolean;
  label?: string;
  uci?: string;
}

export interface Track { positions: Frame[]; index: number }

export function startTrack(fen: string, requiresReview = false): Track {
  return {positions: [{fen, requiresReview}], index: 0};
}

export function append(track: Track, next: Frame): Track {
  const {positions, index} = track;
  if (positions[index].fen === next.fen && positions[index].requiresReview === next.requiresReview) return track;
  return {positions: [...positions.slice(0, index + 1), next], index: index + 1};
}

// Incomplete boards stay editable, but must never reach legal move generation or the engine.
export function playable(input: string): string {
  const text = input.trim().replace(/\s+/g, " ");
  const fields = text.split(" ");
  // chess.js parses clock fields with parseInt, accepting partial numbers.
  if (fields.length !== 6 || !/^\d+$/.test(fields[4]) || !/^\d+$/.test(fields[5]) ||
      Number(fields[4]) > 100 || Number(fields[5]) > 65535) throw new Error("Check the FEN and paste all six fields.");
  let fen;
  try { fen = validFen(text); }
  catch { throw new Error("Check the pieces and kings before continuing."); }
  const game = new Chess(fen);
  // Chess.js accepts castling rights without rooks. The native engine cannot
  // open those positions, so reject them before showing a playable preview.
  if (fields[2] !== "-") {
    const rights = possibleCastling(boardSquares(game));
    if (fields[2] !== rights.filter(right => fields[2].includes(right)).join("")) {
      throw new Error("Check the pieces and kings before continuing.");
    }
  }
  const inactive = game.turn() === "w" ? "b" : "w";
  if (game.isAttacked(game.findPiece({type: "k", color: inactive})[0], game.turn())) {
    throw new Error("Only the side to move can be in check.");
  }
  return fen;
}

export function previewFen(value: string) {
  try { return playable(value); } catch { return null; }
}

export function toggleTurn(draft: Track): Track {
  const current = draft.positions[draft.index];
  if (current.changedTurn) return {...draft, index: draft.index - 1};
  const fields = current.fen.split(" ");
  fields[1] = fields[1] === "w" ? "b" : "w";
  fields[3] = "-";
  return append(draft, {fen: fields.join(" "), requiresReview: true, changedTurn: true});
}

function boardSquares(game: Chess) {
  return game.board().flat().map(piece => !piece ? "." : piece.color === "w" ? piece.type.toUpperCase() : piece.type);
}

// Preserve facts established by play after an edit. A rook that has returned
// to its corner cannot regain castling rights at the review step.
export function manualReview(fen: string, played: string[]) {
  const game = new Chess(fen);
  const turn = game.turn();
  const squares = boardSquares(game);
  const touched = new Set(played.flatMap(move => [move.slice(0, 2), move.slice(2, 4)]));
  const allowedRights = possibleCastling(squares).filter(right => {
    const rank = right === right.toUpperCase() ? "1" : "8";
    const file = right.toLowerCase() === "k" ? "h" : "a";
    return !touched.has("e" + rank) && !touched.has(file + rank);
  });
  const knownEp = played.length ? fen.split(" ")[3] : undefined;
  if (!allowedRights.length && (knownEp || !possibleEnPassant(squares, turn).length)) return null;
  return {squares, turn, allowedRights, knownEp, clocks: fen.split(" ").slice(4).join(" ")};
}
