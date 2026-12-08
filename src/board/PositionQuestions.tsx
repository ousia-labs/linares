import {useEffect, useMemo, useState} from "react";
import {errorText} from "../api";
import {useTranslation} from "../i18n";
import {possibleCastling, possibleEnPassant, reviewedFen} from "./recognition";

export function PositionQuestions({squares, onReady}: {squares: string[]; onReady: (fen: string | null) => void}) {
  const t = useTranslation();
  const [turn, setTurn] = useState<"w" | "b" | null>(null);
  const [castling, setCastling] = useState("");
  const [enPassant, setEnPassant] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const rights = possibleCastling(squares);
  const castlingLabels: Record<string, string> = {
    K: t("White can still castle kingside"),
    Q: t("White can still castle queenside"),
    k: t("Black can still castle kingside"),
    q: t("Black can still castle queenside"),
  };
  const lastMoves = possibleEnPassant(squares, turn);
  const review = useMemo(() => {
    try { return {fen: reviewedFen(squares, turn, castling, enPassant), error: ""}; }
    catch (failure) { return {fen: null, error: errorText(failure)}; }
  }, [squares, turn, castling, enPassant]);
  useEffect(() => { onReady(confirmed ? review.fen : null); }, [confirmed, review.fen, onReady]);
  function invalidate() {
    setConfirmed(false);
    onReady(null);
  }
  return <div className="position-questions">
    <fieldset className="photo-field"><legend>{t("Side to move")}</legend><div className="segmented">
      {(["w", "b"] as const).map(colour => <button key={colour} aria-pressed={turn === colour} className={turn === colour ? "active" : ""} onClick={() => {setTurn(colour); setEnPassant(null); invalidate();}}>{t(colour === "w" ? "White to move" : "Black to move")}</button>)}
    </div></fieldset>
    {rights.length > 0 && <fieldset className="photo-field"><legend>{t("Castling: select all that apply")}</legend>
      <p className="castling-question">{t("The king and that rook must never have moved. Ignore pieces blocking the way for now.")}</p>
      <div className="photo-castling">{rights.map(right =>
        <label key={right}><input type="checkbox" checked={castling.includes(right)} onChange={event => {setCastling(event.target.checked ? castling + right : castling.replace(right, "")); invalidate();}} /><span>{castlingLabels[right]} <span className="castling-notation">({right.toLowerCase() === "k" ? "O-O" : "O-O-O"})</span></span></label>
      )}</div>
    </fieldset>}
    {lastMoves.length > 0 && <label className="photo-field photo-last-move">{t("Last move")}<select aria-label={t("Last move")} value={enPassant ?? ""} onChange={event => {setEnPassant(event.target.value || null); invalidate();}}>
      <option value="" disabled>{t("Choose the last move")}</option><option value="-">{t("None of these moves")}</option>
      {lastMoves.map(move => <option key={move.target} value={move.target}>{move.move}</option>)}
    </select></label>}
    <label className="photo-confirm"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />{t("Position and orientation are correct")}</label>
    {confirmed && review.error && <p className="inline-error" role="alert">{t(review.error)}</p>}
  </div>;
}
