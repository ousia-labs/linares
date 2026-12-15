import {describe, expect, it} from "vitest";
import {reviewedFen} from "./recognition";
import {EMPTY, START, linePosition, move, place} from "./board";
import {append, manualReview, playable, previewFen, startTrack, toggleTurn} from "./setup";

describe("setup history and import", () => {
  it("keeps incomplete boards editable but refuses them as play positions", () => {
    expect(previewFen(EMPTY)).toBeNull();
    const draft = place(EMPTY, "c1", "wK");
    expect(previewFen(draft)).toBeNull();
    expect(previewFen(place(draft, "c8", "bK"))).toContain("2k5");
  });

  it("checks all six FEN fields, including clocks, before loading a preview", () => {
    expect(playable("  " + START.replace(" w ", "\nw  ") + "  ")).toBe(START);
    for (const bad of ["0", "0 2x", "0.5 2", "0 0", "0 65536", "101 2"]) {
      expect(previewFen(START.replace("0 1", bad))).toBeNull();
    }
  });

  it("rejects castling flags without the corresponding rook", () => {
    expect(previewFen("4k3/8/8/8/8/8/8/4K3 w K - 0 1")).toBeNull();
    expect(previewFen("4k3/8/8/8/8/8/8/4K2R w K - 0 1")).not.toBeNull();
  });

  it("requires the checked king to be on move", () => {
    const checked = "4k3/8/8/8/8/8/4R3/4K3 b - - 0 1";
    expect(playable(checked)).toBe(checked);
    expect(() => playable(checked.replace(" b ", " w "))).toThrow("Only the side to move");
  });

  it("restores en passant and the review state when switching the turn back", () => {
    const ep = "4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 11";
    const original = startTrack(ep);
    const changed = toggleTurn(original);
    expect(changed.positions[1].fen).toMatch(/ b - - 0 11$/);
    const back = toggleTurn(changed);
    expect(back.positions[back.index]).toEqual(original.positions[0]);
  });

  it("keeps the move number and excludes castling rights lost by playing moves after an edit", () => {
    const moves = ["h1h2", "h8h7", "h2h1", "h7h8"];
    const fen = linePosition("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 10", moves);
    const review = manualReview(fen, moves)!;
    expect(review.allowedRights).toEqual(["Q", "q"]);
    expect(reviewedFen(review.squares, review.turn, "Qq", review.knownEp!, review.clocks)).toBe(fen);
  });

  it("asks about en passant only when the last move is unknown", () => {
    const fen = "4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 11";
    expect(manualReview(fen, ["d7d5"])).toBeNull();
    expect(manualReview(fen, [])).not.toBeNull();
  });

  it("trims only the undone branch and preserves a manual edit at the same FEN", () => {
    const start = startTrack(START);
    const line = append(start, {fen: move(START, "d2", "d4"), requiresReview: false});
    const edited = append({...line, index: 0}, {fen: START, requiresReview: true});
    expect(edited.positions).toEqual([...start.positions, {fen: START, requiresReview: true}]);
    expect(append(edited, edited.positions[1])).toBe(edited);
    expect(line.positions[1].fen).not.toBe(START);
  });
});
