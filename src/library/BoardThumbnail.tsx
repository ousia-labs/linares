import { Chess } from "chess.js";
import { Piece } from "../art/Pieces";
import type { PlayerSide } from "../api";

export function BoardThumbnail({ fen, id, orientation }: { fen: string; id: string; orientation: PlayerSide }) {
  const squares = new Chess(fen).board().flat();
  if (orientation === "black") squares.reverse();
  return (
    <div className="board-thumbnail" data-board-id={id} aria-hidden="true">
      {squares.map((piece, index) => {
        return <span className={(Math.floor(index / 8) + index) % 2 ? "dark" : "light"} key={index}>
          {piece && <i data-mini-piece><Piece code={piece.color + piece.type.toUpperCase()} /></i>}
        </span>;
      })}
    </div>
  );
}
