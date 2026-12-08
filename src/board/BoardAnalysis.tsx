import { useEffect, useMemo, useState } from "react";
import { Chess } from "chess.js";
import { call } from "../api";
import { useTranslation } from "../i18n";
import { moveArrow } from "./moveArrow";
import { positionEvaluation } from "./board";

export function useBoardAnalysis(fen: string, enabled: boolean) {
  const terminal = useMemo(() => positionEvaluation(fen), [fen]);
  const [result, setResult] = useState<{fen: string; evaluation?: NonNullable<ReturnType<typeof positionEvaluation>>; move?: string; failed?: boolean} | null>(null);
  useEffect(() => {
    setResult(null);
    if (!enabled || terminal) return;
    let active = true;
    let started = false;
    let finished = false;
    const requestId = crypto.randomUUID();
    const timer = window.setTimeout(async () => {
      started = true;
      try {
        const analysis = await call("analyze_position", {
          requestId,
          request: {fen, moves: [], searchMoves: [], timeMs: 700, multiPv: 1},
        });
        if (!active) return;
        const evaluation = positionEvaluation(fen, analysis.lines.find(line => line.rank === 1));
        if (analysis.scorePerspective !== "white" || new Chess(analysis.fen).fen() !== new Chess(fen).fen() || !evaluation || !moveArrow(fen, analysis.bestMove)) {
          throw new Error("Invalid board analysis result");
        }
        setResult({fen, evaluation, move: analysis.bestMove});
      } catch (error) {
        if (active) {
          console.warn("Board analysis unavailable", error);
          setResult({fen, failed: true});
        }
      } finally {
        finished = true;
      }
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
      if (started && !finished) void call("cancel_analysis", {requestId}).catch(console.warn);
    };
  }, [fen, enabled, terminal]);

  const current = enabled && result?.fen === fen ? result : null;
  return {evaluation: terminal ?? current?.evaluation ?? null, move: current?.move, failed: current?.failed ?? false, loading: enabled && !terminal && !current};
}

export function EvaluationBar({analysis, orientation}: {analysis: ReturnType<typeof useBoardAnalysis>; orientation: "white" | "black"}) {
  const t = useTranslation();
  const [previous, setPrevious] = useState(analysis.evaluation);
  useEffect(() => { if (analysis.evaluation) setPrevious(analysis.evaluation); }, [analysis.evaluation]);
  const value = analysis.evaluation ?? (analysis.loading ? previous : null);
  const whiteFavoured = (value?.whitePercent ?? 50) >= 50;
  const label = value ? t(analysis.loading ? "Previous evaluation: {score}. Updating." : "Evaluation: {score}", {score: value.label}) : t(analysis.loading ? "Evaluating position" : "Evaluation unavailable");
  return <div className="evaluation-bar" role="img" aria-label={label} aria-busy={analysis.loading} title={label} data-state={value ? analysis.loading ? "loading" : "ready" : "unknown"} data-orientation={orientation}>
    {value && <div className="evaluation-white" style={{height: `${value.whitePercent}%`}} />}
    <span className="evaluation-label" aria-hidden="true" style={value ? {fontSize: `${Math.min(.647, 3.2 / value.shortLabel.length)}rem`} : undefined} data-side={(orientation === "white") === whiteFavoured ? "bottom" : "top"} data-colour={value ? whiteFavoured ? "white" : "black" : "unknown"}>{value?.shortLabel ?? "-"}</span>
  </div>;
}

export function BestMoveHint({fen, orientation, analysis}: {fen: string; orientation: "white" | "black"; analysis: ReturnType<typeof useBoardAnalysis>}) {
  const t = useTranslation();
  if (analysis.failed) return <span className="move-hint-error" role="status">{t("Move hint unavailable")}</span>;
  const arrow = analysis.move ? moveArrow(fen, analysis.move, orientation) : null;
  return arrow && <svg className="move-hint" viewBox="0 0 80 80" role="img" aria-label={t("Best move: {move}", {move: arrow.san})} data-from={arrow.from} data-to={arrow.to}>
    <path d={arrow.path} />
    <polygon points={arrow.head} />
  </svg>;
}
