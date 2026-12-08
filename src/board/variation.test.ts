import {describe, expect, it} from "vitest";
import {START, move} from "./board";
import {parseVariation} from "./variation";

describe("playable variation links", () => {
  it("builds legal frames and notation from the message's immutable position", () => {
    const line = parseVariation(START, "#variation=e2e4,e7e5,g1f3")!;
    expect(line.label).toBe("1. e4 e5 2. Nf3");
    expect(line.moves[1].label).toBe("1... e5");
    expect(line.positions).toHaveLength(4);
    expect(line.positions[0]).toBe(START);
    expect(line.positions[1]).toBe(move(START, "e2", "e4"));
    expect(line.positions[3]).toContain("5N2");
  });
  it("handles Black to move, castling, underpromotion and en passant", () => {
    expect(parseVariation(move(START, "e2", "e4"), "#variation=c7c5")?.label).toBe("1... c5");
    expect(parseVariation("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 12", "#variation=e1g1,e8c8")?.label).toBe("12. O-O O-O-O");
    expect(parseVariation("7k/P7/8/8/8/8/8/K7 w - - 0 1", "#variation=a7a8n")?.moves[0].san).toBe("a8=N");
    expect(parseVariation(START, "#variation=e2e4,a7a6,e4e5,d7d5,e5d6")?.moves[4].san).toBe("exd6");
  });
  it("rejects malformed, oversized, illegal and incomplete lines without partial previews", () => {
    for (const href of ["#variation=", "#variation=e2e5", "#variation=e2e4,e7e4", "#variation=e2e4,", "#variation=e2e4?x=1", "#variation=e2e4%2Ce7e5", "https://example.com/#variation=e2e4", `#variation=${Array(129).fill("g1f3").join(",")}`]) {
      expect(parseVariation(START, href)).toBeNull();
    }
    expect(parseVariation("invalid", "#variation=e2e4")).toBeNull();
    expect(parseVariation("7k/P7/8/8/8/8/8/K7 w - - 0 1", "#variation=a7a8")).toBeNull();
  });
});
