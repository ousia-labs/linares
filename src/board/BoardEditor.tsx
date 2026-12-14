import { useEffect, useState } from "react";
import { Chess, type Square } from "chess.js";
import { Chessboard, defaultPieces } from "react-chessboard";
import {
  ArrowDownUp,
  Undo2,
  Redo2,
  RotateCcw,
  Eraser,
  X,
  Pencil,
  MousePointer2,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  Save,
  Check,
} from "lucide-react";
import { EMPTY, START, PIECES, NAMES, place, validFen } from "./board";
import { errorText, type PlayerSide } from "../api";
import { SavedVariations, useSavedVariations } from "./SavedVariations";
import { type Variation } from "./variation";
import { useTranslation } from "../i18n";
import { BestMoveHint, EvaluationBar, useBoardAnalysis } from "./BoardAnalysis";
import { BoardCoordinates } from "./BoardCoordinates";

type BoardPosition = { fen: string; requiresReview: boolean; label?: string; uci?: string };

interface Props {
  fen: string;
  orientation: PlayerSide;
  onFlip: () => void;
  onChange: (fen: string) => void;
  onEditing: (editing: boolean) => void;
  onDraftChange?: (fen: string, requiresReview: boolean) => void;
  variation?: Variation;
  threadId?: string;
  allowSetup?: boolean;
  showBestMove?: boolean;
  bestMoveAvailable?: boolean;
  onToggleBestMove?: () => void;
}

export function BoardEditor({ fen, orientation, onFlip, onChange, onEditing, onDraftChange, variation, threadId, allowSetup = true, showBestMove = false, bestMoveAvailable = false, onToggleBestMove }: Props) {
  const t = useTranslation();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<BoardPosition>({fen, requiresReview: false});
  const [brush, setBrush] = useState<string | null>("wP");
  const [selected, setSelected] = useState<string | null>(null);
  const [history, setHistory] = useState<{positions: BoardPosition[]; index: number}>(() => ({
    positions: variation?.positions.map((fen, index) => ({fen, requiresReview: false, ...variation.moves[index - 1]})) ?? [{fen, requiresReview: false}],
    index: 0,
  }));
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
  const shown = editing ? draft.fen : fen;
  const shownRequiresReview = editing ? draft.requiresReview : requiresReview;
  useEffect(() => { onDraftChange?.(shown, shownRequiresReview); }, [shown, shownRequiresReview, onDraftChange]);
  const turn = shown.split(" ")[1];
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

  function edit(value: boolean) {
    setEditing(value);
    onEditing(value);
    setDraft({fen, requiresReview});
    setError("");
    setSelected(null);
  }
  function commit(next: string, playedMove?: {label: string; uci: string}, needsReview = shownRequiresReview) {
    setError("");
    try {
      const clean = validFen(next);
      onChange(clean);
      if (clean !== fen || needsReview !== requiresReview) {
        setHistory(current => ({positions: [...current.positions.slice(0, current.index + 1), {fen: clean, requiresReview: needsReview, ...playedMove}], index: current.index + 1}));
      }
      setEditing(false);
      onEditing(false);
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    }
  }
  function jumpTo(index: number) {
    if (busy || editing || !history.positions[index]) return;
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
  function updateDraft(next: string) {
    setDraft(current => next === current.fen ? current : {fen: next, requiresReview: true});
  }
  function paint(square: string, piece = brush, from?: string) {
    try {
      updateDraft(place(draft.fen, square, piece, from));
      setError("");
    } catch (e) {
      setError(errorText(e));
    }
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
      {(allowSetup || !variation) && <div className="board-toolbar">
        {allowSetup && <div className="segmented" aria-label={t("Board mode")}>
          <button
            className={!editing ? "active" : ""}
            aria-pressed={!editing}
            onClick={() => { if (editing) commit(draft.fen); }}
          >
            <MousePointer2 size={15} />
            {t("Play")}
          </button>
          <button
            className={editing ? "active" : ""}
            aria-pressed={editing}
            onClick={() => { if (!editing) edit(true); }}
          >
            <Pencil size={15} />
            {t("Set up")}
          </button>
        </div>}
        {allowSetup && <div className="tools">
          <button
            className="icon"
            title={t("Undo move")}
            aria-label={t("Undo move")}
            disabled={busy || editing || history.index === 0}
            onClick={() => jumpTo(history.index - 1)}
          >
            <Undo2 size={17} />
          </button>
          <button
            className="icon"
            title={t("Redo move")}
            aria-label={t("Redo move")}
            disabled={busy || editing || history.index === history.positions.length - 1}
            onClick={() => jumpTo(history.index + 1)}
          >
            <Redo2 size={17} />
          </button>
          <button
            className="icon"
            title={t("Flip board")}
            aria-label={t("Flip board")}
            onClick={onFlip}
          >
            <ArrowDownUp size={17} />
          </button>
          <button
            className="icon"
            title={t("Starting position")}
            aria-label={t("Starting position")}
            disabled={busy}
            onClick={() => (editing ? setDraft({fen: START, requiresReview: false}) : commit(START, undefined, false))}
          >
            <RotateCcw size={17} />
          </button>
        </div>}
        {!allowSetup && !variation && <button
          className="icon-button move-hint-toggle"
          title={t(showBestMove ? "Hide best move" : "Show best move")}
          aria-label={t(showBestMove ? "Hide best move" : "Show best move")}
          aria-pressed={showBestMove}
          disabled={!bestMoveAvailable || !onToggleBestMove}
          onClick={onToggleBestMove}
        >
          <Lightbulb size={19} aria-hidden="true" />
        </button>}
      </div>}
      <div className={!allowSetup ? "evaluated-board" : undefined}>
      {!allowSetup && <BoardCoordinates orientation={orientation} />}
      <div
        className="board-frame"
        data-testid="chessboard"
        data-fen={shown}
        aria-label={t("Chess position")}
      >
        <Chessboard
          options={{
            id: "position-board",
            position: shown,
            boardOrientation: orientation,
            showNotation: allowSetup,
            darkSquareStyle: { backgroundColor: "var(--board-dark)" },
            lightSquareStyle: { backgroundColor: "var(--board-light)" },
            darkSquareNotationStyle: { color: "var(--board-coordinate-dark)", fontSize: "11px" },
            lightSquareNotationStyle: { color: "var(--board-coordinate-light)", fontSize: "11px" },
            animationDurationInMs: 120,
            allowDragging: !busy,
            allowDragOffBoard: editing,
            allowDrawingArrows: !editing,
            onSquareClick: ({ square }) => click(square),
            canDragPiece: ({ piece }) => editing || piece.pieceType[0] === turn,
            onPieceDrop: ({ sourceSquare, targetSquare, piece }) => {
              if (editing) {
                if (targetSquare)
                  paint(targetSquare, piece.pieceType, sourceSquare);
                else {
                  const b = new Chess(draft.fen, { skipValidation: true });
                  b.remove(sourceSquare as Square);
                  updateDraft(b.fen());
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
                {defaultPieces[`${turn}${p}`]()}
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
      {!editing && line.length > 1 && <nav className="variation-controls" aria-label={t("Variation moves")}>
        <div className="variation-navigation">
          <button className="icon-button" aria-label={t("Previous move")} title={t("Previous move")} disabled={busy || history.index === lineStart} onClick={() => jumpTo(history.index - 1)}><ChevronLeft size={22} /></button>
          <div className="variation-position">
            <output>{history.index - lineStart} / {line.length - 1}</output>
            {threadId && <button className="icon-button" title={t(alreadySaved ? "Variation saved" : "Save variation")} aria-label={t(alreadySaved ? "Variation saved" : "Save variation")} disabled={busy || !variations.loaded || alreadySaved} onClick={() => void variations.save(line[0].fen, lineMoves)}>{alreadySaved ? <Check size={19} /> : <Save size={19} />}</button>}
          </div>
          <button className="icon-button" aria-label={t("Next move")} title={t("Next move")} disabled={busy || history.index === lineEnd} onClick={() => jumpTo(history.index + 1)}><ChevronRight size={22} /></button>
        </div>
        <div className="variation-moves">
          {line.map((position, index) => <button key={index} aria-current={lineStart + index === history.index ? "step" : undefined} disabled={busy} onClick={() => jumpTo(lineStart + index)}>{index === 0 ? t("Start") : position.label}</button>)}
        </div>
      </nav>}
      {editing && (
        <div className="setup-controls">
          <div className="palette" aria-label={t("Piece palette")}>
            {PIECES.map((p) => (
              <button
                key={p}
                title={t(`${p[0] === "w" ? "White" : "Black"} ${NAMES[p[1]]}`)}
                aria-label={t(`${p[0] === "w" ? "White" : "Black"} ${NAMES[p[1]]}`)}
                aria-pressed={brush === p}
                className={brush === p ? "selected" : ""}
                onClick={() => setBrush(p)}
              >
                {defaultPieces[p]()}
              </button>
            ))}
            <button
              className={`palette-eraser${brush === null ? " selected" : ""}`}
              title={t("Remove piece")}
              aria-label={t("Remove piece")}
              aria-pressed={brush === null}
              onClick={() => setBrush(null)}
            >
              <Eraser size={20} />
            </button>
          </div>
          <div className="setup-row">
            <button className="text-button" onClick={() => updateDraft(EMPTY)}>
              {t("Clear board")}
            </button>
          </div>
        </div>
      )}
      <SavedVariations variations={variations} onOpen={openVariation} />
      {error && (
        <p className="inline-error" role="alert">
          {t(error)}
        </p>
      )}
    </>
  );
}
