import { useCallback, useState, type ReactNode } from "react";
import { Chess } from "chess.js";
import { ChevronLeft, LoaderCircle, Settings as SettingsIcon } from "lucide-react";
import { isNative, errorText, type PlayerSide, type Settings, type Thread } from "../api";
import type { Variation } from "./variation";
import { useTranslation } from "../i18n";
import { Dialog } from "../ui/Dialog";
import { BoardEditor } from "./BoardEditor";
import { PhotoPosition, type ReviewedPhoto } from "./PhotoPosition";
import { PositionQuestions } from "./PositionQuestions";

export type BoardView = { thread: Thread | null; fen: string; imageFile?: File; variation?: Variation };

export function BoardFlow({ boardView, settings, settingsPending, analysisAvailable, busy, alert, onSettingsChange, onOpenSettings, onCreate, onClose, onError }: {
  boardView: BoardView;
  settings: Settings;
  settingsPending: boolean;
  analysisAvailable: boolean;
  busy: boolean;
  alert: ReactNode;
  onSettingsChange: (patch: Partial<Settings>) => Promise<void>;
  onOpenSettings: () => void;
  onCreate: (fen: string, playerSide: PlayerSide) => Promise<Thread>;
  onClose: () => void;
  onError: (error: string) => void;
}) {
  const t = useTranslation();
  const [boardFen, setBoardFen] = useState(boardView.fen);
  const [orientation, setOrientation] = useState<PlayerSide>(boardView.thread?.playerSide ?? "white");
  const [boardDraft, setBoardDraft] = useState(boardView.fen);
  const [boardEditing, setBoardEditing] = useState(!!boardView.imageFile);
  const [boardRequiresReview, setBoardRequiresReview] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewedPosition, setReviewedPosition] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const manualSetup = !boardView.thread && !boardView.imageFile;
  const needsReview = manualSetup && boardRequiresReview;

  const photoReady = useCallback((position: ReviewedPhoto | null) => {
    setBoardEditing(position === null);
    if (position) {
      setBoardFen(position.fen);
      setOrientation(position.orientation);
    }
  }, []);

  const boardDraftChanged = useCallback((position: string, requiresReview: boolean) => {
    setBoardDraft(position);
    setBoardRequiresReview(requiresReview);
  }, []);

  function closeBoard() {
    if (!saving) onClose();
  }

  async function useBoardPosition(confirmedPosition?: string) {
    if (!isNative || saving || busy || (boardEditing && !confirmedPosition)) return;
    setSaving(true);
    onError("");
    try {
      await onCreate(confirmedPosition ?? boardFen, orientation);
      onClose();
    } catch (failure) {
      onError(errorText(failure));
    } finally {
      setSaving(false);
    }
  }

  return <>
    <header className="mobile-header">
      <button className="icon-button" aria-label={t("Close board")} disabled={saving} onClick={closeBoard}>
        <ChevronLeft size={24} />
      </button>
      <button className="icon-button" title={t("Settings")} aria-label={t("Settings")} onClick={onOpenSettings}><SettingsIcon size={20} /></button>
    </header>
    {alert}
    <main className="board-content" inert={saving}>
      {boardView.imageFile ? <PhotoPosition file={boardView.imageFile} onReady={photoReady} /> : <BoardEditor
        fen={boardFen}
        orientation={orientation}
        onFlip={() => setOrientation(side => side === "white" ? "black" : "white")}
        onChange={setBoardFen}
        onEditing={setBoardEditing}
        onDraftChange={boardDraftChanged}
        variation={boardView.variation}
        threadId={boardView.thread?.id}
        allowSetup={!boardView.thread}
        showBestMove={settings.showBestMove}
        bestMoveAvailable={isNative && analysisAvailable && !busy}
        onToggleBestMove={settingsPending ? undefined : () => void onSettingsChange({showBestMove: !settings.showBestMove})}
      />}
    </main>
    <footer className="board-footer">
      <button className="filled-button neutral-action wide" disabled={saving || busy || (!needsReview && (!isNative || (boardEditing && !manualSetup)))} onClick={() => {
        if (needsReview) { setReviewedPosition(null); setReviewOpen(true); }
        else void useBoardPosition(manualSetup ? boardDraft : undefined);
      }}>
        {saving && <LoaderCircle size={17} className="spin" />}
        {t(needsReview ? "Continue" : "Start new analysis")}
      </button>
    </footer>
    {reviewOpen && manualSetup && (
      <Dialog title="Review position" hideTitle dismissible={!saving} onClose={() => setReviewOpen(false)}>
        {alert}
        <div inert={saving}>
          <PositionQuestions key={boardDraft} squares={new Chess(boardDraft, {skipValidation: true}).board().flat().map(piece => piece ? piece.color === "w" ? piece.type.toUpperCase() : piece.type : ".")} onReady={setReviewedPosition} />
        </div>
        <footer className="sheet-footer">
          <button className="filled-button neutral-action wide" disabled={!isNative || !reviewedPosition || saving || busy} onClick={() => { if (reviewedPosition) void useBoardPosition(reviewedPosition); }}>
            {saving && <LoaderCircle size={17} className="spin" />}{t("Start new analysis")}
          </button>
        </footer>
      </Dialog>
    )}
  </>;
}
