import { useState, type ReactNode } from "react";
import { ChevronRight, Pencil } from "lucide-react";
import { errorText, type PlayerSide } from "../api";
import { Piece } from "../art/Pieces";
import { useTranslation } from "../i18n";
import { BoardThumbnail } from "../library/BoardThumbnail";
import { possibleCastling, possibleEnPassant, reviewedFen, squareIndex } from "./recognition";
import { playable } from "./setup";

const rooks: Record<string, string> = {K: "h1", Q: "a1", k: "h8", q: "a8"};
const castleNames: Record<string, string> = {
  K: "White can still castle kingside", Q: "White can still castle queenside",
  k: "Black can still castle kingside", q: "Black can still castle queenside",
};
type Step = "turn" | "castle" | "last" | "confirm";
type Side = "w" | "b";

export function PositionQuestions({squares, orientation, turn: givenTurn, allowedRights, knownEp, clocks, editor, correcting, onContinue}: {
  squares: string[];
  orientation: PlayerSide;
  turn?: Side;
  allowedRights?: string[];
  knownEp?: string;
  clocks?: string;
  editor?: ReactNode;
  correcting?: boolean;
  onContinue: (fen: string) => void;
}) {
  const t = useTranslation();
  const rights = allowedRights ?? possibleCastling(squares);
  const [turn, setTurn] = useState<Side | null>(givenTurn ?? null);
  const [kept, setKept] = useState(rights);
  const [last, setLast] = useState<string | null>(knownEp ?? null);
  const [step, setStep] = useState<Step>(!givenTurn ? "turn" : rights.length ? "castle" : "last");
  const [error, setError] = useState("");
  const moves = knownEp ? [] : possibleEnPassant(squares, turn);
  const single = rights.length === 1;
  const chooseTurn = (side: Side) => {
    try {
      playable(reviewedFen(squares, side, "", "-"));
      setTurn(side);
      setError("");
      if (side !== turn) setLast(null);
      if (!turn && rights.length) setStep("castle");
      else setStep(possibleEnPassant(squares, side).length && (turn !== side || !last) ? "last" : "confirm");
    } catch (failure) { setError(errorText(failure)); }
  };
  function chooseRights(next: string[]) {
    setKept(next);
    setStep(moves.length && !last ? "last" : "confirm");
  }
  function finish() {
    try {
      onContinue(playable(reviewedFen(squares, turn, kept.join(""), last, clocks)));
    } catch (failure) { setError(errorText(failure)); }
  }
  return <div className="position-questions">
    {step === "turn" ? editor : <>
      <div className="review-diagram">
        <BoardThumbnail fen={reviewedFen(squares, turn, "", "-")} orientation={orientation} id="review-position" />
        {step === "castle" && rights.map(right => {
          const index = squareIndex(rooks[right]);
          const place = orientation === "white" ? index : 63 - index;
          return <button key={right} className="rook-choice" aria-label={t(castleNames[right])}
            style={{left: (place % 8) * 12.5 + "%", top: Math.floor(place / 8) * 12.5 + "%"}}
            aria-pressed={kept.includes(right)}
            onClick={() => {
              if (single) chooseRights([right]);
              else setKept(rights.filter(r => r === right ? !kept.includes(r) : kept.includes(r)));
            }} />;
        })}
      </div>
      {editor && <button className="plain-button edit-board" onClick={() => setStep("turn")}><Pencil size={16} />{t("Edit board")}</button>}
    </>}
    {step === "turn" && !correcting && !squares.includes("?") && <section role="group" aria-label={t("Side to move")}>
      <h3>{t("Whose turn is it?")}</h3>
      <div className="turn-choices">
        {(["w","b"] as const).map(side => <button key={side} aria-pressed={turn === side}
          aria-label={t(side === "w" ? "White to move" : "Black to move")} onClick={() => chooseTurn(side)}>
          <Piece code={side + "K"} />{t(side === "w" ? "White" : "Black")}
        </button>)}
      </div>
    </section>}
    {step === "castle" && <section>
      <h3 aria-live="polite">{t(single ? "Can this rook still castle?" : "Which rooks can still castle?")}</h3>
      <p>{t("The king and rook must never have moved. Ignore any pieces between them.")}</p>
      {!single && <p>{t("Tap a rook to change the selection.")}</p>}
      <div className="castle-actions">
        <button className="plain-button" onClick={() => chooseRights([])}>{t(single ? "No" : "No castling")}</button>
        {single ? <button className="filled-button" onClick={() => chooseRights(rights)}>{t("Yes")}</button>
          : kept.length ? <button className="filled-button" onClick={() => chooseRights(kept)}>
            {kept.length === rights.length ? t("Keep all") : t("Keep selected") + " (" + kept.length + ")"}
          </button> : <button className="plain-button" onClick={() => setKept(rights)}>{t("Select all")}</button>}
      </div>
    </section>}
    {step === "last" && <section>
      <h3 aria-live="polite">{t("What was the last move?")}</h3>
      <div className="last-choices">
        {[...moves, {target: "-", move: t("None of these moves")}].map(option =>
          <button key={option.target} aria-pressed={last === option.target}
            onClick={() => {setLast(option.target); setStep("confirm");}}>{option.move}</button>)}
      </div>
    </section>}
    {step === "confirm" && <section>
      {!givenTurn && <button className="photo-row" onClick={() => setStep("turn")}>{t("Side to move")}<span>{t(turn === "w" ? "White" : "Black")}</span><ChevronRight size={17} /></button>}
      {!!rights.length && <button className="photo-row" onClick={() => setStep("castle")}>{t("Castling")}<span>{kept.map(r => rooks[r]).join(" · ") || t("None")}</span><ChevronRight size={17} /></button>}
      {!!moves.length && <button className="photo-row" onClick={() => setStep("last")}>{t("Last move")}<span>{moves.find(m => m.target === last)?.move ?? t("None")}</span><ChevronRight size={17} /></button>}
      <button className="filled-button wide" onClick={finish}>{t("Confirm position")}</button>
    </section>}
    {error && <p className="inline-error" role="alert">{t(error)}</p>}
  </div>;
}
