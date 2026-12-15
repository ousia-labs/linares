import { PIECES } from "../board/board";

const images = import.meta.glob<string>("./[wb][KQRBNP].webp", {eager: true, import: "default"});

export function Piece({code}: {code: string}) {
  return <img className="drawn-piece" src={images[`./${code}.webp`]} alt="" draggable={false} />;
}

export const illustratedBoard = {
  pieces: Object.fromEntries(PIECES.map(code => [code, () => <Piece code={code} />])),
  darkSquareStyle: {backgroundColor: "transparent"},
  lightSquareStyle: {backgroundColor: "transparent"},
  showNotation: false,
};
