import { Chess } from "chess.js";

type Point = [number, number];

export function moveArrow(fen: string, uci: string, orientation: "white" | "black" = "white") {
  const move = new Chess(fen).moves({verbose: true}).find((candidate) => candidate.lan === uci);
  if (!move) return null;
  const centre = (square: string): Point => {
    const x = "abcdefgh".indexOf(square[0]) * 10 + 5;
    const y = (8 - Number(square[1])) * 10 + 5;
    return orientation === "white" ? [x, y] : [80 - x, 80 - y];
  };
  const start = centre(move.from), end = centre(move.to);
  const points: Point[] = [start];
  // A knight's long leg comes first; the elbow is not an intermediate square.
  if (move.piece === "n") {
    points.push(Math.abs(end[0] - start[0]) > Math.abs(end[1] - start[1]) ? [end[0], start[1]] : [start[0], end[1]]);
  }
  points.push(end);
  const unit = (a: Point, b: Point): Point => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
  };
  const first = unit(start, points[1]), last = unit(points[points.length - 2], end);
  points[0] = [start[0] + first[0] * 3.4, start[1] + first[1] * 3.4];
  const base: Point = [end[0] - last[0] * 3, end[1] - last[1] * 3];
  points[points.length - 1] = base;
  const halfHead = 10 / 6; // Full width is one third of a square.
  const head: Point[] = [end, [base[0] - last[1] * halfHead, base[1] + last[0] * halfHead], [base[0] + last[1] * halfHead, base[1] - last[0] * halfHead]];
  return {
    from: move.from, to: move.to, san: move.san,
    path: points.map((point, index) => `${index ? "L" : "M"} ${point.join(" ")}`).join(" "),
    head: head.map((point) => point.join(",")).join(" "),
  };
}
