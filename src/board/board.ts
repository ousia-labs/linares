import {
  Chess,
  DEFAULT_POSITION,
  validateFen,
  type Square,
  type PieceSymbol,
  type Color,
} from "chess.js";
import type { AnalysisLine } from "../api";

export const START = DEFAULT_POSITION;
export const EMPTY = "8/8/8/8/8/8/8/8 w - - 0 1";
export const PIECES = [
  "wK",
  "wQ",
  "wR",
  "wB",
  "wN",
  "wP",
  "bK",
  "bQ",
  "bR",
  "bB",
  "bN",
  "bP",
];
export const NAMES: Record<string, string> = {
  K: "king",
  Q: "queen",
  R: "rook",
  B: "bishop",
  N: "knight",
  P: "pawn",
};

export function validFen(fen: string): string {
  const result = validateFen(fen.trim());
  if (!result.ok) throw new Error(result.error);
  const board = new Chess(fen.trim());
  return board.fen();
}

export function place(
  fen: string,
  square: string,
  piece: string | null,
  from?: string,
): string {
  const board = new Chess(fen, { skipValidation: true });
  if (from) board.remove(from as Square);
  board.remove(square as Square);
  if (
    piece &&
    !board.put(
      { type: piece[1].toLowerCase() as PieceSymbol, color: piece[0] as Color },
      square as Square,
    )
  ) {
    throw new Error("There can only be one king of each color.");
  }
  const parts = board.fen().split(" ");
  parts[3] = "-";
  parts[4] = "0";
  return parts.join(" ");
}

export function move(
  fen: string,
  from: string,
  to: string,
  promotion = "q",
): string {
  const board = new Chess(fen);
  board.move({ from, to, promotion });
  return board.fen();
}

export function linePosition(fen: string, moves: string[]): string {
  const board = new Chess(fen);
  for (const uci of moves)
    board.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci[4],
    });
  return board.fen();
}

export function scoreLabel(type: string, score: number): string {
  if (type === "mate") return `${score < 0 ? "-" : ""}M${Math.abs(score)}`;
  return `${score > 0 ? "+" : ""}${(score / 100).toFixed(2)}`;
}

export function positionEvaluation(fen: string, line?: AnalysisLine) {
  const board = new Chess(fen);
  if (board.isCheckmate()) return {label: board.turn() === "b" ? "1-0" : "0-1", shortLabel: board.turn() === "b" ? "1-0" : "0-1", whitePercent: board.turn() === "b" ? 100 : 0};
  if (board.isDraw()) return {label: "0.00", shortLabel: "0.0", whitePercent: 50};
  if (!line || line.rank !== 1 || !Number.isFinite(line.score) || !["cp", "mate"].includes(line.scoreType) || ![null, "lower", "upper"].includes(line.bound)) return null;
  const bound = line.bound === "lower" ? ">=" : line.bound === "upper" ? "<=" : "";
  const shortBound = line.bound === "lower" ? "\u2265" : line.bound === "upper" ? "\u2264" : "";
  const shortScore = line.scoreType === "mate"
    ? `${line.score < 0 ? "-" : ""}M${Math.min(99, Math.abs(line.score))}${Math.abs(line.score) > 99 ? "+" : ""}`
    : new Intl.NumberFormat("en", {signDisplay: "exceptZero", notation: Math.abs(line.score) >= 10000 ? "compact" : "standard", minimumFractionDigits: Math.abs(line.score) >= 10000 ? 0 : 1, maximumFractionDigits: 1}).format(line.score / 100);
  return {
    label: bound + scoreLabel(line.scoreType, line.score),
    shortLabel: shortBound + shortScore,
    // Compress large advantages to fit the bar; this is not a win probability.
    whitePercent: line.scoreType === "mate" ? (line.score > 0 ? 100 : 0) : 50 + 50 * Math.tanh(line.score / 400),
  };
}
