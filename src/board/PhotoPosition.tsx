import {useEffect, useState} from "react";
import {Chessboard, defaultPieces} from "react-chessboard";
import {Eraser, LoaderCircle, RotateCw, RotateCcw, Undo2, X} from "lucide-react";
import {call, errorText} from "../api";
import {NAMES, PIECES} from "./board";
import {useTranslation} from "../i18n";
import {readRecognition, rotatePosition, squareIndex, squareName, type Recognition} from "./recognition";
import {PositionQuestions} from "./PositionQuestions";

function readPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read this photo."));
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.readAsDataURL(file);
  });
}

export function PhotoPosition({file, onReady}: {file: File; onReady: (fen: string | null) => void}) {
  const t = useTranslation();
  const [result, setResult] = useState<Recognition | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [imageUrl, setImageUrl] = useState<string>();
  useEffect(() => {
    let active = true;
    const url = URL.createObjectURL(file);
    setImageUrl(url);
    onReady(null);
    setResult(null);
    setError("");
    void readPhoto(file).then(image => active ? call("recognize_position", {image}) : undefined).then(value => {
      if (active && value) {
        const recognition = readRecognition(value);
        setImageUrl(recognition.previewImage ?? url);
        setResult(recognition);
      }
    }).catch(failure => { if (active) setError(errorText(failure)); });
    return () => { active = false; URL.revokeObjectURL(url); };
  }, [file, attempt, onReady]);
  return <>
    {imageUrl && <div className="source-photo"><img key={imageUrl} src={imageUrl} alt={t("Imported chess position")} onError={event => {event.currentTarget.hidden = true;}} /></div>}
    {error ? <div className="photo-error"><p role="alert">{t(error)}</p><button className="secondary" onClick={() => setAttempt(value => value + 1)}><RotateCcw size={17} />{t("Try again")}</button></div>
      : !result ? <div className="recognition-status photo-loading" role="status"><LoaderCircle size={20} className="spin" aria-hidden="true" />{t("Recognizing position")}</div>
      : <PhotoReview key={attempt} result={result} onReady={onReady} />}
  </>;
}

function PhotoReview({result, onReady}: {result: Recognition; onReady: (fen: string | null) => void}) {
  const t = useTranslation();
  const [squares, setSquares] = useState(result.squares);
  const [past, setPast] = useState<string[][]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const unresolved = squares.includes("?");
  const position = Object.fromEntries(squares.flatMap((piece, index) => piece === "." || piece === "?" ? [] : [[squareName(index), {pieceType: `${piece === piece.toUpperCase() ? "w" : "b"}${piece.toUpperCase()}`}]]));
  function change(next: string[], record = true) {
    if (record) setPast(history => [...history, squares]);
    setSquares(next);
    setSelected(null);
    onReady(null);
  }
  function put(piece: string) {
    if (selected === null) return;
    const next = [...squares];
    next[selected] = piece;
    change(next);
  }
  return <div className="photo-review">
    <div className="board-toolbar">
      <button className="icon-button" title={t("Undo correction")} aria-label={t("Undo correction")} disabled={!past.length} onClick={() => {change(past[past.length - 1], false); setPast(history => history.slice(0, -1));}}><Undo2 size={20} /></button>
      <button className="icon-button" title={t("Rotate position 90 degrees")} aria-label={t("Rotate position 90 degrees")} onClick={() => change(rotatePosition(squares))}><RotateCw size={20} /></button>
    </div>
    <div className="board-frame" data-testid="photo-board" aria-label={t("Review position")}>
      <Chessboard options={{
        id: "photo-review-board", position, boardOrientation: "white", animationDurationInMs: 120,
        darkSquareStyle: {backgroundColor: "var(--board-dark)"}, lightSquareStyle: {backgroundColor: "var(--board-light)"},
        darkSquareNotationStyle: {color: "var(--board-coordinate-dark)", fontSize: "11px"}, lightSquareNotationStyle: {color: "var(--board-coordinate-light)", fontSize: "11px"},
        allowDrawingArrows: false, allowDragOffBoard: true,
        onSquareClick: ({square}) => setSelected(squareIndex(square)),
        onPieceDrop: ({sourceSquare, targetSquare}) => {
          const next = [...squares];
          const source = squareIndex(sourceSquare);
          if (targetSquare) next[squareIndex(targetSquare)] = squares[source];
          if (targetSquare !== sourceSquare) next[source] = ".";
          change(next);
          return true;
        },
        squareRenderer: ({square, children}) => <div className="square-hit" style={selected === squareIndex(square) ? {boxShadow: "inset 0 0 0 4px var(--board-mark)"} : undefined} role="button" tabIndex={0} aria-label={t(squares[squareIndex(square)] === "?" ? "Uncertain square {square}" : "Square {square}", {square})} onKeyDown={event => {if (event.key === "Enter" || event.key === " ") {event.preventDefault(); setSelected(squareIndex(square));}}}>{children}{squares[squareIndex(square)] === "?" && <span className="unknown-piece" aria-hidden="true">?</span>}</div>,
      }} />
    </div>
    {selected !== null && <div className="photo-piece-picker" role="group" aria-label={t("Correct piece")}>
      <div className="photo-piece-heading"><span>{squareName(selected)}</span><button className="icon-button small" aria-label={t("Close piece picker")} onClick={() => setSelected(null)}><X size={17} /></button></div>
      <div className="palette">{PIECES.map(piece => <button key={piece} aria-label={t(`${piece[0] === "w" ? "White" : "Black"} ${NAMES[piece[1]]}`)} title={t(`${piece[0] === "w" ? "White" : "Black"} ${NAMES[piece[1]]}`)} onClick={() => put(piece[0] === "w" ? piece[1] : piece[1].toLowerCase())}>{defaultPieces[piece]()}</button>)}<button className="palette-eraser" aria-label={t(squares[selected] === "?" ? "Mark square empty" : "Remove piece")} title={t(squares[selected] === "?" ? "Mark square empty" : "Remove piece")} onClick={() => put(".")}><Eraser size={20} /></button></div>
    </div>}
    {unresolved ? <p className="photo-uncertainty" role="status">{t("Tap each ? to choose a piece or mark the square empty.")}</p> : <PositionQuestions key={squares.join("")} squares={squares} onReady={onReady} />}
  </div>;
}
