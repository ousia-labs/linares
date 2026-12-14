import { Chess } from "chess.js";
import { defaultPieces } from "react-chessboard";
import type { PlayerSide } from "../api";

export function BoardThumbnail({ fen, id, orientation }: { fen: string; id: string; orientation: PlayerSide }) {
  const squares = new Chess(fen).board().flat();
  if (orientation === "black") squares.reverse();
  return (
    <div className="board-thumbnail" data-board-id={id} aria-hidden="true">
      {squares.map((piece, index) => {
        const Piece = piece ? defaultPieces[`${piece.color}${piece.type.toUpperCase()}`] : null;
        return <span className={(Math.floor(index / 8) + index) % 2 ? "dark" : "light"} key={index}>
          {Piece && <i data-mini-piece><Piece svgStyle={{ width: "100%", height: "100%" }} /></i>}
        </span>;
      })}
    </div>
  );
}
