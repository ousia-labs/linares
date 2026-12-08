import {describe, expect, it} from "vitest";
import {START} from "./board";
import {moveArrow} from "./moveArrow";

describe("best move arrows", () => {
  it("points to square centres with a head one third of a square wide", () => {
    const arrow = moveArrow(START, "e2e4")!;
    expect(arrow.path).toBe("M 45 61.6 L 45 48");
    const [tip, left, right] = arrow.head.split(" ").map(point => point.split(",").map(Number));
    expect(tip).toEqual([45, 45]);
    expect(Math.hypot(left[0] - right[0], left[1] - right[1])).toBeCloseTo(10 / 3);
    expect(moveArrow(START, "e2e4", "black")!.path).toBe("M 35 18.4 L 35 32");
  });

  it("uses long-leg-first L shapes for knight jumps in either orientation", () => {
    expect(moveArrow(START, "g1f3")!.path).toBe("M 65 71.6 L 65 55 L 58 55");
    expect(moveArrow(START, "g1f3", "black")!.path).toBe("M 15 8.4 L 15 25 L 22 25");
    const fen = "7k/8/8/8/8/5N2/8/K7 w - - 0 1";
    expect(moveArrow(fen, "f3h4")!.path).toBe("M 58.4 55 L 75 55 L 75 48");
  });

  it("keeps diagonal moves straight and handles castling and underpromotion", () => {
    const castle = moveArrow("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1", "e1g1")!;
    expect(castle.san).toBe("O-O");
    expect(castle.path).toBe("M 48.4 75 L 62 75");
    expect(moveArrow("7k/P7/8/8/8/8/8/K7 w - - 0 1", "a7a8n")!.san).toBe("a8=N");
    const bishop = moveArrow("7k/8/8/8/8/2B5/8/K7 w - - 0 1", "c3f6")!;
    expect(bishop.path.match(/L/g)).toHaveLength(1);
    const [, left, right] = bishop.head.split(" ").map(point => point.split(",").map(Number));
    expect(Math.hypot(left[0] - right[0], left[1] - right[1])).toBeCloseTo(10 / 3);
  });

  it("rejects illegal, missing and malformed engine moves", () => {
    for (const move of ["", "0000", "(none)", "e2e5", "e7e5", "e2e2", "e2e4x"]) {
      expect(moveArrow(START, move)).toBeNull();
    }
    expect(moveArrow("7k/6Q1/6K1/8/8/8/8/8 b - - 0 1", "h8g8")).toBeNull();
  });
});
