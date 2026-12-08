import { Chess } from "chess.js";

export interface Variation {
  positions: string[];
  moves: { uci: string; san: string; label: string }[];
  label: string;
}

export function parseVariation(fen: string, href: string): Variation | null {
  if (!href.startsWith("#variation=") || href.length > 1024) return null;
  const moves = href.slice("#variation=".length).split(",");
  if (moves.length > 128 || moves.some((move) => !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move))) return null;
  try {
    const board = new Chess(fen);
    const positions = [board.fen()];
    const labels: string[] = [];
    const steps = moves.map((uci, index) => {
      const white = board.turn() === "w";
      const number = board.moveNumber();
      const {san} = board.move({from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4]});
      const label = `${number}${white ? "." : "..."} ${san}`;
      labels.push(white || index === 0 ? label : san);
      positions.push(board.fen());
      return {uci, san, label};
    });
    return {positions, moves: steps, label: labels.join(" ")};
  } catch {
    return null;
  }
}
