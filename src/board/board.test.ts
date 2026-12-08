import { describe, it, expect } from "vitest";
import {
  START,
  EMPTY,
  move,
  place,
  validFen,
  linePosition,
  scoreLabel,
  positionEvaluation,
} from "./board";
import type { AnalysisLine } from "../api";

describe("position editing", () => {
  it("accepts legal moves and rejects illegal ones", () => {
    expect(move(START, "e2", "e4")).toContain("4P3");
    expect(() => move(START, "e2", "e5")).toThrow();
  });
  it("allows incomplete drafts but never validates them for analysis", () => {
    const draft = place(EMPTY, "e1", "wK");
    expect(draft).toContain("4K3");
    expect(() => validFen(draft)).toThrow();
    expect(validFen(place(draft, "e8", "bK"))).toContain("4k3");
  });
  it("supports castling and underpromotion", () => {
    expect(move("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1", "e1", "g1")).toContain(
      "R4RK1",
    );
    expect(move("7k/P7/8/8/8/8/8/K7 w - - 0 1", "a7", "a8", "n")).toContain(
      "N6k",
    );
  });
  it("keeps the base FEN immutable when inspecting a line", () => {
    expect(linePosition(START, ["e2e4", "e7e5"])).toContain("4p3");
    expect(START).not.toContain("4p3");
    expect(scoreLabel("cp", 35)).toBe("+0.35");
    expect(scoreLabel("mate", -3)).toBe("-M3");
  });
});

describe("position evaluation", () => {
  const line: AnalysisLine = {rank: 1, depth: 12, scoreType: "cp", score: 100, bound: null, pv: [], san: []};
  it("keeps scores from White's perspective regardless of turn", () => {
    expect(positionEvaluation(START, line)?.label).toBe("+1.00");
    expect(positionEvaluation(move(START, "e2", "e4"), line)).toEqual(positionEvaluation(START, line));
    expect(positionEvaluation(START, line)!.whitePercent).toBeGreaterThan(50);
    expect(positionEvaluation(START, {...line, score: -100})!.whitePercent).toBeLessThan(50);
  });
  it("shows mates and score bounds without treating them as centipawns", () => {
    expect(positionEvaluation(START, {...line, scoreType: "mate", score: -3})).toEqual({label: "-M3", shortLabel: "-M3", whitePercent: 0});
    expect(positionEvaluation(START, {...line, scoreType: "mate", score: 2})).toEqual({label: "M2", shortLabel: "M2", whitePercent: 100});
    expect(positionEvaluation(START, {...line, bound: "lower"})?.label).toBe(">=+1.00");
    expect(positionEvaluation(START, {...line, bound: "upper"})?.label).toBe("<=+1.00");
  });
  it("recognizes terminal positions locally and distinguishes unknown from equal", () => {
    expect(positionEvaluation("7k/6Q1/6K1/8/8/8/8/8 b - - 0 1")).toEqual({label: "1-0", shortLabel: "1-0", whitePercent: 100});
    expect(positionEvaluation("8/8/8/8/8/6k1/6q1/7K w - - 0 1")).toEqual({label: "0-1", shortLabel: "0-1", whitePercent: 0});
    expect(positionEvaluation("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1")).toEqual({label: "0.00", shortLabel: "0.0", whitePercent: 50});
    expect(positionEvaluation(START)).toBeNull();
    expect(positionEvaluation(START, {...line, score: 0})).toEqual({label: "0.00", shortLabel: "0.0", whitePercent: 50});
  });
  it("rejects malformed scores and keeps large scores inside the bar", () => {
    for (const invalid of [{score: NaN}, {score: Infinity}, {scoreType: "unknown"}, {rank: 2}, {bound: "unknown"}]) expect(positionEvaluation(START, {...line, ...invalid})).toBeNull();
    for (const score of [-100000, 100000]) {
      const value = positionEvaluation(START, {...line, score})!;
      expect(value.whitePercent).toBeGreaterThanOrEqual(0);
      expect(value.whitePercent).toBeLessThanOrEqual(100);
    }
  });
  it("keeps compact scores short without changing the full evaluation", () => {
    for (const [score, shortLabel] of [[35, "+0.4"], [-125, "-1.3"], [-1, "0.0"], [99999, "+1K"], [-99999, "-1K"]] as const) {
      expect(positionEvaluation(START, {...line, score})?.shortLabel).toBe(shortLabel);
      expect(positionEvaluation(START, {...line, score})?.label).toBe(scoreLabel("cp", score));
    }
    expect(positionEvaluation(START, {...line, scoreType: "mate", score: -120})?.shortLabel).toBe("-M99+");
  });
});
