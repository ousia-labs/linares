import {useEffect, useState} from "react";
import {Chessboard} from "react-chessboard";
import {Eraser, RotateCw, RotateCcw, Undo2, X} from "lucide-react";
import {call, errorText, type PlayerSide} from "../api";
import {NAMES, PIECES} from "./board";
import {useTranslation} from "../i18n";
import {photoBoard, readRecognition, rotatePhoto, squareIndex, squareName, type PhotoBoard, type Recognition} from "./recognition";
import {Piece, illustratedBoard} from "../art/Pieces";
import {ThinkingMark} from "../chat/Conversation";
import {PositionQuestions} from "./PositionQuestions";

// iOS Photos returns a data URL. File inputs supply a browser File.
export type PhotoSource = File | string;

function readPhoto(file: PhotoSource): Promise<string> {
  if (typeof file === "string") return Promise.resolve(file.slice(file.indexOf(",") + 1));
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read this photo."));
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.readAsDataURL(file);
  });
}

type Continue = (fen: string, side: PlayerSide) => void;

export function PhotoPosition({file, onContinue}: {file: PhotoSource; onContinue: Continue}) {
  const t = useTranslation();
  const [result, setResult] = useState<Recognition | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [imageUrl, setImageUrl] = useState<string>();
  useEffect(() => {
    let active = true;
    const url = typeof file === "string" ? file : URL.createObjectURL(file);
    setImageUrl(url);
    setResult(null);
    setError("");
    void readPhoto(file).then(image => active ? call("recognize_position", {image}) : undefined).then(value => {
      if (active && value) {
        const recognition = readRecognition(value);
        setImageUrl(recognition.previewImage ?? url);
        setResult(recognition);
      }
    }).catch(failure => { if (active) setError(errorText(failure)); });
    return () => { active = false; if (typeof file !== "string") URL.revokeObjectURL(url); };
  }, [file, attempt]);
  return <>
    {imageUrl && !result && <div className="source-photo"><img key={imageUrl} src={imageUrl} alt={t("Imported chess position")} onError={event => {event.currentTarget.hidden = true;}} /></div>}
    {error ? <div className="photo-error"><p role="alert">{t(error)}</p><button className="secondary" onClick={() => setAttempt(value => value + 1)}><RotateCcw size={17} />{t("Try again")}</button></div>
      : !result ? <div className="photo-loading" role="status" aria-label={t("Recognizing position")}><ThinkingMark /></div>
      : <PhotoReview key={attempt} result={result} imageUrl={imageUrl} onContinue={onContinue} />}
  </>;
}

function PhotoReview({result, onContinue, imageUrl}: {result: Recognition; onContinue: Continue; imageUrl?: string}) {
  const t = useTranslation();
  const [board, setBoard] = useState(() => photoBoard(result.squares));
  const {squares, orientation} = board;
  const [past, setPast] = useState<PhotoBoard[]>([]);
  const [original, setOriginal] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const unresolved = squares.includes("?");
  const position = Object.fromEntries(squares.flatMap((piece, index) => piece === "." || piece === "?" ? [] : [[squareName(index), {pieceType: `${piece === piece.toUpperCase() ? "w" : "b"}${piece.toUpperCase()}`}]]));
  function change(next: PhotoBoard, record = true) {
    if (record) setPast(history => [...history, board]);
    setBoard(next);
    setSelected(null);
  }
  function put(piece: string) {
    if (selected === null) return;
    const next = [...squares];
    next[selected] = piece;
    change({...board, squares: next});
  }
  const editor = <>
    {original && <div className="source-photo"><img src={imageUrl} alt={t("Imported chess position")} /></div>}
    <div hidden={original}>
    <div className="board-frame" data-testid="photo-board" aria-label={t("Review position")}>
      <Chessboard options={{
        id: "photo-review-board", position, boardOrientation: orientation, animationDurationInMs: 120,
        ...illustratedBoard,
        allowDrawingArrows: false, allowDragOffBoard: true,
        onSquareClick: ({square}) => setSelected(squareIndex(square)),
        onPieceDrop: ({sourceSquare, targetSquare}) => {
          const next = [...squares];
          const source = squareIndex(sourceSquare);
          if (targetSquare) next[squareIndex(targetSquare)] = squares[source];
          if (targetSquare !== sourceSquare) next[source] = ".";
          change({...board, squares: next});
          return true;
        },
        squareRenderer: ({square, children}) => <div className="square-hit" style={selected === squareIndex(square) ? {boxShadow: "inset 0 0 0 4px var(--board-mark)"} : undefined} role="button" tabIndex={0} aria-label={t(squares[squareIndex(square)] === "?" ? "Uncertain square {square}" : "Square {square}", {square})} onKeyDown={event => {if (event.key === "Enter" || event.key === " ") {event.preventDefault(); setSelected(squareIndex(square));}}}>{children}{squares[squareIndex(square)] === "?" && <span className="unknown-piece" aria-hidden="true">?</span>}</div>,
      }} />
    </div>
    </div>
    <div className="board-toolbar">
      <button className="plain-button compare-photo" onClick={() => setOriginal(!original)}><img alt="" src={imageUrl} />{t(original ? "Show board" : "Show photo")}</button>
      <button className="icon-button" aria-label={t("Undo correction")} disabled={original || !past.length}
        onClick={() => {change(past[past.length - 1], false); setPast(history => history.slice(0, -1));}}><Undo2 size={20} /></button>
      <button className="icon-button" aria-label={t("Rotate position 90 degrees")} disabled={original} onClick={() => change(rotatePhoto(board))}><RotateCw size={20} /></button>
    </div>
    {!original && selected !== null && <div className="photo-piece-picker" role="group" aria-label={t("Correct piece")}>
      <div className="photo-piece-heading"><span>{squareName(selected)}</span><button className="icon-button small" aria-label={t("Close piece picker")} onClick={() => setSelected(null)}><X size={17} /></button></div>
      <div className="palette">{PIECES.map(piece => <button key={piece} aria-label={t(`${piece[0] === "w" ? "White" : "Black"} ${NAMES[piece[1]]}`)} title={t(`${piece[0] === "w" ? "White" : "Black"} ${NAMES[piece[1]]}`)} onClick={() => put(piece[0] === "w" ? piece[1] : piece[1].toLowerCase())}><Piece code={piece} /></button>)}<button className="palette-eraser" aria-label={t(squares[selected] === "?" ? "Mark square empty" : "Remove piece")} title={t(squares[selected] === "?" ? "Mark square empty" : "Remove piece")} onClick={() => put(".")}><Eraser size={20} /></button></div>
    </div>}
    {!original && unresolved && selected === null && <p className="photo-uncertainty" role="status">{t("Tap each ? to choose a piece or mark the square empty.")}</p>}
  </>;
  return <div className="photo-review">
    <h1 className="screen-title">{t("Review position")}</h1>
    <PositionQuestions key={orientation + squares.join("")} squares={squares} orientation={orientation}
      editor={editor} correcting={original || selected !== null} onContinue={fen => onContinue(fen, orientation)} />
  </div>;
}
