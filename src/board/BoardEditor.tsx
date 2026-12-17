import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Chess, type Square } from "chess.js";
import { Chessboard } from "react-chessboard";
import { ArrowDownUp, Undo2, Redo2, RotateCcw, X, ChevronLeft, ChevronRight, ClipboardPaste, Check } from "lucide-react";
import { Piece, illustratedBoard } from "../art/Pieces";
import { SketchBulb } from "../art/Sketches";
import { append, playable, previewFen, startTrack, toggleTurn, type Track } from "./setup";
import { EMPTY, START, PIECES, NAMES, place, validFen } from "./board";
import { errorText, type PlayerSide } from "../api";
import { SavedVariations, useSavedVariations } from "./SavedVariations";
import { type Variation } from "./variation";
import { useTranslation } from "../i18n";
import { BestMoveHint, EvaluationBar, useBoardAnalysis } from "./BoardAnalysis";
import { BoardCoordinates } from "./BoardCoordinates";

interface Props {
  fen: string;
  orientation: PlayerSide;
  onFlip: () => void;
  onChange: (fen: string) => void;
  onContinue?: (position: string, requiresReview: boolean, played: string[]) => void;
  variation?: Variation;
  threadId?: string;
  allowSetup?: boolean;
  showBestMove?: boolean;
  bestMoveAvailable?: boolean;
  onToggleBestMove?: () => void;
}

export function BoardEditor({ fen, orientation, onFlip, onChange, onContinue, variation, threadId, allowSetup = true, showBestMove = false, bestMoveAvailable = false, onToggleBestMove }: Props) {
  const t = useTranslation();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Track>(() => startTrack(fen));
  const [input, setInput] = useState<string | null>(null);
  const pasting = input !== null;
  const pasted = input && previewFen(input);
  const [brush, setBrush] = useState("wP");
  const [selected, setSelected] = useState<string | null>(null);
  const [history, setHistory] = useState<Track>(() => ({
    positions: variation?.positions.map((fen, index) => ({fen, requiresReview: false, ...variation.moves[index - 1]})) ?? [{fen, requiresReview: false}],
    index: 0,
  }));
  const moves = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = moves.current;
    const active = node?.querySelector<HTMLElement>("[aria-current]");
    if (node && active) node.scrollLeft += active.getBoundingClientRect().left - node.getBoundingClientRect().left - (node.clientWidth - active.offsetWidth) / 2;
  }, [history, editing]);
  const requiresReview = history.positions[history.index].requiresReview;
  const [error, setError] = useState("");
  const variations = useSavedVariations(threadId, setError);
  const { lines: savedLines, busy } = variations;
  const [promotion, setPromotion] = useState<{
    from: string;
    to: string;
  } | null>(null);
  useEffect(() => {
    setSelected(null);
  }, [fen]);
  const current = draft.positions[draft.index];
  const incomplete = !previewFen(current.fen);
  const shown = pasted || (editing ? current.fen : fen);
  const turn = shown.split(" ")[1];
  const empty = shown.split(" ")[0] === EMPTY.split(" ")[0];
  const track = editing ? draft : history;
  let lineStart = history.index;
  while (lineStart > 0 && history.positions[lineStart].label) lineStart--;
  let lineEnd = history.index;
  while (history.positions[lineEnd + 1]?.label) lineEnd++;
  const line = history.positions.slice(lineStart, lineEnd + 1);
  const lineMoves = line.slice(1).map(position => position.uci ?? "");
  const alreadySaved = savedLines.some(saved => saved.variation?.positions[0] === line[0].fen && saved.moves.join(",") === lineMoves.join(","));
  const analysis = useBoardAnalysis(fen, bestMoveAvailable && !allowSetup && !editing && !promotion);

  function openVariation(line: Variation | null) {
    if (busy) return false;
    if (!line) { setError("Could not open this saved variation."); return false; }
    onChange(line.positions[0]);
    setHistory({positions: line.positions.map((fen, index) => ({fen, requiresReview: false, ...line.moves[index - 1]})), index: 0});
    setSelected(null);
    setPromotion(null);
    setError("");
    return true;
  }

  function switchMode(placing: boolean) {
    if (placing === editing) return;
    if (placing) {
      if (!incomplete && current.fen !== fen) setDraft(startTrack(fen, requiresReview));
    } else if (!incomplete) {
      setHistory(previous => append(previous, current));
      onChange(current.fen);
    }
    setEditing(placing);
    setError("");
    setSelected(null);
  }

  function commit(next: string, playedMove?: {label: string; uci: string}, needsReview = !!playedMove && requiresReview) {
    const clean = validFen(next);
    setError("");
    onChange(clean);
    setHistory(previous => append(previous, {fen: clean, requiresReview: needsReview, ...playedMove}));
    setSelected(null);
    return true;
  }
  function jumpTo(index: number) {
    if (busy || !track.positions[index]) return;
    if (editing) {
      setDraft({...draft, index});
      setError("");
      return;
    }
    setError("");
    setSelected(null);
    setPromotion(null);
    try {
      onChange(history.positions[index].fen);
      setHistory(current => ({...current, index}));
    } catch (e) {
      setError(errorText(e));
    }
  }
  function updateDraft(next: string, review = true) {
    setDraft(previous => append(previous, {fen: next, requiresReview: review}));
    setError("");
  }
  function paint(square: string, piece: string | null = brush, from?: string) {
    try {
      const game = new Chess(current.fen, {skipValidation: true});
      if (!from && game.get(square as Square)) piece = null;
      if (piece?.[1] === "P" && /[18]$/.test(square)) throw new Error("Pawns belong on ranks 2 through 7.");
      const king = piece?.[1] === "K" ? game.findPiece({color: piece[0] === "w" ? "w" : "b", type: "k"})[0] : undefined;
      updateDraft(place(current.fen, square, piece, from ?? king));
    } catch (e) { setError(errorText(e)); }
  }
  function loadFen() {
    try {
      const next = playable(input ?? "");
      if (editing) updateDraft(next, false);
      else commit(next);
      setInput(null);
    } catch (failure) { setError(errorText(failure)); }
  }
  function proceed() {
    try {
      const played = shown === fen ? lineMoves.slice(0, history.index - lineStart) : [];
      onContinue?.(playable(shown), editing ? current.requiresReview : requiresReview, played);
    } catch (failure) { setError(errorText(failure)); }
  }
  function attempt(from: string, to: string, promotionPiece?: string): boolean {
    if (busy) return false;
    const board = new Chess(fen);
    const choices = board
      .moves({ square: from as Square, verbose: true })
      .filter((m) => m.to === to);
    if (!choices.length) {
      setSelected(null);
      return false;
    }
    if (!promotionPiece && choices.some((m) => m.promotion)) {
      setPromotion({ from, to });
      return false;
    }
    try {
      const number = board.moveNumber();
      const played = board.move({from, to, promotion: promotionPiece});
      commit(board.fen(), {label: `${number}${played.color === "w" ? "." : "..."} ${played.san}`, uci: played.from + played.to + (played.promotion ?? "")});
      setSelected(null);
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    }
  }
  function click(square: string) {
    if (busy) return;
    if (editing) {
      paint(square);
      return;
    }
    if (selected === square) {
      setSelected(null);
      return;
    }
    if (selected && attempt(selected, square)) return;
    const piece = new Chess(fen).get(square as Square);
    setSelected(piece?.color === turn ? square : null);
  }
  const squareStyles: Record<string, React.CSSProperties> = {};
  if (selected && !editing) {
    squareStyles[selected] = { boxShadow: "inset 0 0 0 4px var(--board-mark)" };
    for (const m of new Chess(fen).moves({
      square: selected as Square,
      verbose: true,
    })) {
      squareStyles[m.to] = {
        backgroundImage:
          "radial-gradient(circle, #25252870 16%, transparent 18%)",
      };
    }
  }
  return (
    <>
      {allowSetup && <div className="setup-modes" role="group" aria-label={t("Board mode")}>
        {[false, true].map(placing => {
          const label = t(placing ? "Place pieces" : "Play moves");
          return <button key={label} aria-label={label} disabled={pasting || !!promotion} aria-pressed={editing === placing} onClick={() => switchMode(placing)}>
            {label}{placing && incomplete && <small>{t("Draft")}</small>}
          </button>;
        })}
      </div>}
      {!allowSetup && !variation && <div className="board-toolbar">
        <button
          className="icon-button move-hint-toggle"
          title={t(showBestMove ? "Hide best move" : "Show best move")}
          aria-label={t(showBestMove ? "Hide best move" : "Show best move")}
          aria-pressed={showBestMove}
          aria-busy={bestMoveAvailable && !onToggleBestMove}
          disabled={!bestMoveAvailable || !onToggleBestMove}
          onClick={onToggleBestMove}
        >
          <SketchBulb />
        </button>
      </div>}
      <div className={!allowSetup ? "evaluated-board" : undefined}>
      {!allowSetup && <BoardCoordinates orientation={orientation} />}
      <div
        className="board-frame"
        inert={pasting}
        data-testid="chessboard"
        data-fen={shown}
        aria-label={t("Chess position")}
      >
        <Chessboard
          options={{
            id: "position-board",
            position: shown,
            boardOrientation: orientation,
            ...illustratedBoard,
            animationDurationInMs: 120,
            allowDragging: !busy && !promotion && !pasting,
            allowDragOffBoard: editing,
            allowDrawingArrows: !editing,
            onSquareClick: ({ square }) => click(square),
            canDragPiece: ({ piece }) => editing || piece.pieceType[0] === turn,
            onPieceDrop: ({ sourceSquare, targetSquare, piece }) => {
              if (editing) {
                if (targetSquare)
                  paint(targetSquare, piece.pieceType, sourceSquare);
                else {
                  paint(sourceSquare, null);
                }
                return true;
              }
              return targetSquare ? attempt(sourceSquare, targetSquare) : false;
            },
            squareRenderer: ({ square, children }) => (
              <div
                className="square-hit"
                style={squareStyles[square]}
                role="button"
                tabIndex={0}
                aria-label={t("Square {square}", {square})}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    click(square);
                  }
                }}
              >
                {children}
              </div>
            ),
          }}
        />
        {showBestMove && bestMoveAvailable && !allowSetup && !variation && !editing && !promotion && <BestMoveHint fen={fen} orientation={orientation} analysis={analysis} />}
        {promotion && (
          <div
            className="promotion-picker"
            role="dialog"
            aria-modal="true"
            aria-label={t("Choose promotion piece")}
          >
            {["Q", "R", "B", "N"].map((p) => (
              <button
                key={p}
                title={t(`Promote to ${NAMES[p]}`)}
                aria-label={t(`Promote to ${NAMES[p]}`)}
                onClick={() => {
                  attempt(promotion.from, promotion.to, p.toLowerCase());
                  setPromotion(null);
                }}
              >
                <Piece code={turn + p} />
              </button>
            ))}
            <button
              className="icon"
              aria-label={t("Cancel promotion")}
              onClick={() => setPromotion(null)}
            >
              <X size={18} />
            </button>
          </div>
        )}
      </div>
      {!allowSetup && <EvaluationBar analysis={analysis} orientation={orientation} />}
      </div>
      {!allowSetup && line.length > 1 && <nav className="variation-controls" aria-label={t("Variation moves")}>
        <div className="variation-navigation">
          <button className="icon-button" aria-label={t("Previous move")} title={t("Previous move")} disabled={busy || history.index === lineStart} onClick={() => jumpTo(history.index - 1)}><ChevronLeft size={22} /></button>
          <div className="variation-position">
            <output>{history.index - lineStart} / {line.length - 1}</output>
            {threadId && <button className="icon-button" title={t(alreadySaved ? "Variation saved" : "Save variation")} aria-label={t(alreadySaved ? "Variation saved" : "Save variation")} disabled={busy || !variations.loaded || alreadySaved} onClick={() => void variations.save(line[0].fen, lineMoves)}>{alreadySaved ? <Check size={19} /> : t("Save")}</button>}
          </div>
          <button className="icon-button" aria-label={t("Next move")} title={t("Next move")} disabled={busy || history.index === lineEnd} onClick={() => jumpTo(history.index + 1)}><ChevronRight size={22} /></button>
        </div>
        <div ref={moves} className="variation-moves">
          {line.map((position, index) => <button key={index} aria-current={lineStart + index === history.index ? "step" : undefined} disabled={busy} onClick={() => jumpTo(lineStart + index)}>{index === 0 ? t("Start") : position.label}</button>)}
        </div>
      </nav>}
      {allowSetup && <div className="setup-panel" inert={!!promotion}>
        <div className="tools">
          <button className="icon" aria-label={t("Flip board")} onClick={onFlip}><ArrowDownUp size={19} /></button>
          {!editing && <button className="icon" aria-label={t("Starting position")} disabled={pasting || fen === START} onClick={() => commit(START)}><RotateCcw size={19} /></button>}
          <button className="icon" aria-label={t("Undo move")} disabled={pasting || !track.index} onClick={() => jumpTo(track.index - 1)}><Undo2 size={19} /></button>
          {editing && <button className="turn-toggle" disabled={pasting} onClick={() => {setDraft(toggleTurn); setError("");}}>
            <i data-turn={turn} />{t(turn === "w" ? "White to move" : "Black to move")}
          </button>}
          <button className="icon" aria-label={t("Redo move")} disabled={pasting || track.index === track.positions.length - 1} onClick={() => jumpTo(track.index + 1)}><Redo2 size={19} /></button>
          {editing && <button className="clear-board" disabled={pasting} aria-label={t(empty ? "Starting position" : "Clear board")}
            onClick={() => {updateDraft(empty ? START : EMPTY, !empty); setBrush(empty ? "wP" : "wK");}}>
            {t(empty ? "Reset" : "Clear")}
          </button>}
        </div>
        <div className="setup-tools">
          {pasting ? <textarea autoFocus value={input} rows={3} spellCheck={false} autoCapitalize="none" aria-label={t("Paste FEN")}
            placeholder={t("Paste FEN")} onChange={event => {setInput(event.target.value); setError("");}} />
          : editing ? <div className="palette" role="group" aria-label={t("Piece palette")}>
            {PIECES.map(p => <button key={p} aria-pressed={brush === p}
              aria-label={t(`${p[0] === "w" ? "White" : "Black"} ${NAMES[p[1]]}`)} onClick={() => setBrush(p)}>
              <Piece code={p} />
            </button>)}
          </div> : line.length > 1 ? <nav ref={moves} className="variation-moves" aria-label={t("Variation moves")}>
            {line.map((position, index) => <button key={index} aria-current={lineStart + index === history.index ? "step" : undefined}
              onClick={() => jumpTo(lineStart + index)}>{index === 0 ? t("Start") : position.label}</button>)}
          </nav> : <p>{t("Tap a piece, then its destination.")}</p>}
        </div>
        <div className="setup-footer">
          {pasting ? <>
            <button onClick={() => {setInput(null); setError("");}}>{t("Cancel")}</button>
            <button className="filled-button" disabled={!input.trim()} onClick={loadFen}>{t("Load position")}</button>
          </> : <>
            <button onClick={() => {setSelected(null); setError(""); setInput("");}}><ClipboardPaste size={17} />{t("Paste FEN")}</button>
            <button className="filled-button" onClick={proceed}>{t("Continue")}</button>
          </>}
        </div>
      </div>}
      <SavedVariations variations={variations} onOpen={openVariation} />
      {error && (
        <p className="inline-error" role="alert">
          {t(error)}
        </p>
      )}
    </>
  );
}
