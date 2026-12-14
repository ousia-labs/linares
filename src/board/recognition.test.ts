import {describe, expect, it} from "vitest";
import {photoBoard, placement, possibleCastling, possibleEnPassant, readRecognition, reviewedFen, rotatePhoto, rotatePosition, squareIndex, type Recognition} from "./recognition";

const board = (pieces: Record<string, string>) => {
  const squares = Array<string>(64).fill(".");
  for (const [square, piece] of Object.entries(pieces)) squares[squareIndex(square)] = piece;
  return squares;
};

describe("photo recognition review", () => {
  it("maps a Black-side image to the same squares and castling rights as a White-side image", () => {
    const squares = board({e1: "K", a1: "R", e8: "k", h8: "r", a2: "P", d6: "?"});
    const image = [...squares].reverse();
    const black = photoBoard(image);
    expect(black).toMatchObject({squares, orientation: "black"});
    expect(possibleCastling(black.squares)).toEqual(["Q", "k"]);
    expect(image).toEqual([...squares].reverse());
    const white = rotatePhoto(rotatePhoto(black));
    expect(white).toMatchObject({squares, orientation: "white"});
    expect(rotatePhoto(rotatePhoto(white))).toEqual(black);
  });

  it("keeps the same chess squares across a half turn even with both kings on the same rank", () => {
    const squares = board({b4: "K", g4: "k"});
    const white = photoBoard(squares);
    const black = rotatePhoto(rotatePhoto(white));
    expect(black).toMatchObject({squares, orientation: "black"});
    expect(rotatePhoto(rotatePhoto(black))).toEqual(white);
  });

  it("accepts native JPEG previews and rejects remote or malformed preview URLs", () => {
    const prediction: Recognition = {squares: board({e1: "K", e8: "k"}), scores: [], placement: null, timeMs: 1};
    expect(readRecognition({...prediction, previewImage: "data:image/jpeg;base64,/9j/2Q=="}).previewImage).toBe("data:image/jpeg;base64,/9j/2Q==");
    for (const previewImage of ["https://example.com/photo.jpg", "data:image/svg+xml,<svg/>", "data:image/jpeg;base64,invalid!"]) {
      expect(() => readRecognition({...prediction, previewImage})).toThrow("invalid photo preview");
    }
  });
  it("keeps uncertainty through rotation and undo, and blocks FEN creation until explicitly resolved", () => {
    const squares = board({e1: "K", e8: "k", d4: "?", f4: "?"});
    const prediction: Recognition = {squares, scores: Array(64).fill(0), placement: null, timeMs: 1};
    expect(readRecognition(prediction)).toBe(prediction);
    expect(rotatePosition(squares).filter(piece => piece === "?")).toHaveLength(2);
    expect(() => placement(squares)).toThrow("Resolve every question mark");
    expect(() => reviewedFen(squares, null, "", null)).toThrow("Resolve every question mark");
    squares[squareIndex("d4")] = "N";
    expect(() => reviewedFen(squares, "w", "", "-")).toThrow("Resolve every question mark");
    squares[squareIndex("f4")] = ".";
    expect(reviewedFen(squares, "w", "", "-")).toBe("4k3/8/8/8/3N4/8/8/4K3 w - - 0 1");
  });
  it("rejects malformed predictions but preserves illegal piece arrangements for correction", () => {
    expect(() => readRecognition({squares: []} as unknown as Recognition)).toThrow();
    expect(() => readRecognition({squares: Array(64).fill("<img>")} as Recognition)).toThrow();
    const squares = board({e1: "K", d1: "K", e8: "k"});
    expect(readRecognition({squares} as Recognition).squares).toEqual(squares);
    expect(() => reviewedFen(squares, "w", "", "-")).toThrow("Check the pieces");
  });

  it("rotates actual square assignments, preserves pieces, and returns after four turns", () => {
    const squares = board({a8: "r", b8: "k", h1: "K"});
    const rotated = rotatePosition(squares);
    expect(rotated[squareIndex("h8")]).toBe("r");
    expect(rotated[squareIndex("a1")]).toBe("K");
    expect(rotatePosition(rotatePosition(rotatePosition(rotated)))).toEqual(squares);
    expect(placement(squares)).toBe("rk6/8/8/8/8/8/8/7K");
  });

  it("requires a turn and saves only selected eligible castling rights", () => {
    const squares = board({e1: "K", e8: "k", a1: "R", h1: "R", a8: "r"});
    expect(possibleCastling(squares)).toEqual(["K", "Q", "q"]);
    expect(() => reviewedFen(squares, null, "", null)).toThrow("Choose whose turn");
    expect(reviewedFen(squares, "b", "Qq", null)).toBe("r3k3/8/8/8/8/8/8/R3K2R b Qq - 0 1");
    expect(reviewedFen(squares, "w", "", null).split(" ")[2]).toBe("-");
    expect(reviewedFen(squares, "w", "KQkq", null).split(" ")[2]).toBe("KQq");
  });

  it("asks about the last move only when an adjacent pawn could capture en passant", () => {
    const squares = board({e1: "K", e8: "k", e5: "P", d5: "p"});
    expect(possibleEnPassant(squares, "w")).toEqual([{target: "d6", move: "d7-d5"}]);
    expect(possibleEnPassant(squares, "b")).toEqual([]);
    expect(() => reviewedFen(squares, "w", "", null)).toThrow("Confirm the last move");
    expect(reviewedFen(squares, "w", "", "d6").split(" ")[3]).toBe("d6");
    expect(reviewedFen(squares, "w", "", "-").split(" ")[3]).toBe("-");
    expect(possibleEnPassant(board({e1: "K", e8: "k", d5: "p"}), "w")).toEqual([]);
  });

  it("accepts the last pawn move but omits an en passant target when capturing would expose the king", () => {
    const squares = board({e1: "K", a8: "k", e8: "r", e5: "P", d5: "p"});
    expect(reviewedFen(squares, "w", "", "d6")).toBe("k3r3/8/8/3pP3/8/8/8/4K3 w - - 0 1");
  });
});
