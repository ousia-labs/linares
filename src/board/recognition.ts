import {Chess, validateFen} from "chess.js";
import type {PlayerSide} from "../api";

export interface Recognition {
  squares: string[];
  scores: number[];
  placement: string | null;
  timeMs: number;
  previewImage?: string;
}

export function readRecognition(value: Recognition): Recognition {
  if (!value || !Array.isArray(value.squares) || value.squares.length !== 64 || value.squares.some(piece => typeof piece !== "string" || !/^[.PNBRQKpnbrqk?]$/.test(piece))) {
    throw new Error("Recognition returned an invalid position.");
  }
  if (value.previewImage !== undefined && (typeof value.previewImage !== "string" || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value.previewImage))) {
    throw new Error("Recognition returned an invalid photo preview.");
  }
  return value;
}

export function squareName(index: number): string {
  return `${"abcdefgh"[index % 8]}${8 - Math.floor(index / 8)}`;
}

export function squareIndex(square: string): number {
  if (!/^[a-h][1-8]$/.test(square)) throw new Error("Invalid square");
  return (8 - Number(square[1])) * 8 + "abcdefgh".indexOf(square[0]);
}

export function rotatePosition(squares: string[]): string[] {
  return squares.map((_, index) => squares[(7 - index % 8) * 8 + Math.floor(index / 8)]);
}

export interface PhotoBoard {
  squares: string[];
  orientation: PlayerSide;
  clockwiseOrientation: PlayerSide;
}

// The detector returns image order. Pieces near the two edges carry more weight.
function bottomSide(image: string[]): PlayerSide {
  let balance = 0;
  image.forEach((piece, index) => {
    if (piece === "." || piece === "?") return;
    const row = Math.floor(index / 8);
    balance += (row - 3.5) * (piece === piece.toUpperCase() ? 1 : -1);
  });
  return balance < 0 ? "black" : "white";
}

// Infer each axis once. A half turn must preserve the chess position even
// when the pieces are evenly distributed or have since been corrected.
export function photoBoard(image: string[]): PhotoBoard {
  const orientation = bottomSide(image);
  return {
    squares: orientation === "black" ? [...image].reverse() : image,
    orientation,
    clockwiseOrientation: bottomSide(rotatePosition(image)),
  };
}

export function rotatePhoto({squares, orientation, clockwiseOrientation}: PhotoBoard): PhotoBoard {
  const rotated = rotatePosition(squares);
  return {
    squares: orientation === clockwiseOrientation ? rotated : rotated.reverse(),
    orientation: clockwiseOrientation,
    clockwiseOrientation: orientation === "white" ? "black" : "white",
  };
}

export function placement(squares: string[]): string {
  if (squares.includes("?")) throw new Error("Resolve every question mark before continuing.");
  return Array.from({length: 8}, (_, rank) => squares.slice(rank * 8, rank * 8 + 8).join("").replace(/\.+/g, empty => String(empty.length))).join("/");
}

export function possibleCastling(squares: string[]): string[] {
  const piece = (square: string) => squares[squareIndex(square)];
  return [
    ["K", "e1", "K", "h1", "R"], ["Q", "e1", "K", "a1", "R"],
    ["k", "e8", "k", "h8", "r"], ["q", "e8", "k", "a8", "r"],
  ].filter(([, kingSquare, king, rookSquare, rook]) => piece(kingSquare) === king && piece(rookSquare) === rook).map(([right]) => right);
}

export function possibleEnPassant(squares: string[], turn: "w" | "b" | null): {target: string; move: string}[] {
  if (!turn) return [];
  const row = turn === "w" ? 3 : 4;
  const origin = turn === "w" ? 1 : 6;
  const middle = turn === "w" ? 2 : 5;
  const ownPawn = turn === "w" ? "P" : "p";
  return Array.from({length: 8}, (_, file) => file).filter(file =>
    squares[row * 8 + file] === (turn === "w" ? "p" : "P") &&
    squares[origin * 8 + file] === "." && squares[middle * 8 + file] === "." &&
    ((file > 0 && squares[row * 8 + file - 1] === ownPawn) || (file < 7 && squares[row * 8 + file + 1] === ownPawn)),
  ).map(file => ({target: squareName(middle * 8 + file), move: `${squareName(origin * 8 + file)}-${squareName(row * 8 + file)}`}));
}

export function reviewedFen(squares: string[], turn: "w" | "b" | null, castling: string, enPassant: string | null, clocks = "0 1"): string {
  if (squares.includes("?")) throw new Error("Resolve every question mark before continuing.");
  if (!turn) throw new Error("Choose whose turn it is.");
  const rights = possibleCastling(squares).filter(right => castling.includes(right)).join("") || "-";
  const candidates = possibleEnPassant(squares, turn);
  if (candidates.length && enPassant === null) throw new Error("Confirm the last move.");
  const ep = candidates.some(candidate => candidate.target === enPassant) ? enPassant : "-";
  const fen = `${placement(squares)} ${turn} ${rights} ${ep} ${clocks}`;
  const valid = validateFen(fen);
  if (!valid.ok) throw new Error("Check the pieces and kings before continuing.");
  // A real last pawn move is valid even when a pin prevents capturing it.
  return new Chess(fen).fen();
}
