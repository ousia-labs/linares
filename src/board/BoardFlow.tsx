import { useState, type ReactNode } from "react";
import { ChevronLeft, LoaderCircle, Plus, Settings as SettingsIcon } from "lucide-react";
import { isNative, errorText, type PlayerSide, type Settings, type Thread } from "../api";
import type { Variation } from "./variation";
import { useTranslation } from "../i18n";
import { Dialog } from "../ui/Dialog";
import { TagPicker } from "../library/TagPicker";
import { PositionTitle } from "../library/PositionTitle";
import { defaultTitle } from "../library/positions";
import { resolveTags } from "../library/tags";
import { BoardEditor } from "./BoardEditor";
import { PhotoPosition } from "./PhotoPosition";
import { PositionQuestions } from "./PositionQuestions";
import { manualReview } from "./setup";

export type BoardView = { thread: Thread | null; fen: string; imageFile?: File; variation?: Variation };
type Candidate = {fen: string; side: PlayerSide};

export function BoardFlow({ boardView, tags, settings, settingsPending, analysisAvailable, busy, alert, onSettingsChange, onOpenSettings, onCreate, onClose, onError, onSources }: {
  boardView: BoardView;
  tags: string[];
  settings: Settings;
  settingsPending: boolean;
  analysisAvailable: boolean;
  busy: boolean;
  alert: ReactNode;
  onSettingsChange: (patch: Partial<Settings>) => Promise<void>;
  onOpenSettings: () => void;
  onCreate: (fen: string, playerSide: PlayerSide, tags: string[], title: string) => Promise<Thread>;
  onClose: () => void;
  onSources: () => void;
  onError: (error: string) => void;
}) {
  const t = useTranslation();
  const {thread, imageFile, variation} = boardView;
  const [boardFen, setBoardFen] = useState(boardView.fen);
  const [orientation, setOrientation] = useState<PlayerSide>(thread?.playerSide ?? "white");
  const [review, setReview] = useState<ReturnType<typeof manualReview>>(null);
  const [candidate, setCandidate] = useState<Candidate | null>(null);
  const [title, setTitle] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);

  function namePosition(fen: string, side: PlayerSide) {
    setCandidate({fen, side});
    setChosen([side === "white" ? "White" : "Black"]);
    setDraft("");
    setTitle("");
    onError("");
  }

  function continueSetup(fen: string, manual: boolean, played: string[]) {
    const questions = manual && manualReview(fen, played);
    if (questions) setReview(questions);
    else namePosition(fen, orientation);
  }

  async function savePosition() {
    if (!candidate || !isNative || saving || busy) return;
    setSaving(true);
    onError("");
    try {
      const selected = resolveTags({selected: chosen, draft}, tags, t);
      await onCreate(candidate.fen, candidate.side, selected, title.trim());
      onClose();
    } catch (failure) { onError(errorText(failure)); }
    finally { setSaving(false); }
  }
  const cancelName = () => {setCandidate(null); onError("");};
  const editor = <BoardEditor fen={boardFen} orientation={orientation}
    onFlip={() => setOrientation(side => side === "white" ? "black" : "white")}
    onChange={setBoardFen} onContinue={continueSetup}
    variation={variation} threadId={thread?.id} allowSetup={!thread}
    showBestMove={settings.showBestMove} bestMoveAvailable={isNative && analysisAvailable && !busy}
    onToggleBestMove={settingsPending ? undefined : () => void onSettingsChange({showBestMove: !settings.showBestMove})}
  />;

  return <>
    {thread || imageFile ? <>
      <header className="mobile-header">
        <button className="icon-button" aria-label={t("Close board")} onClick={onClose}><ChevronLeft size={24} /></button>
        {thread && <button className="icon-button branch-position" title={t("Start new analysis")} aria-label={t("Start new analysis")}
          disabled={!isNative || busy} onClick={() => namePosition(boardFen, orientation)}><Plus size={21} /></button>}
        <button className="icon-button" title={t("Settings")} aria-label={t("Settings")} onClick={onOpenSettings}><SettingsIcon size={20} /></button>
      </header>
      {!candidate && alert}
      {thread && <h1 className="screen-title">{thread.title || t(defaultTitle(thread.initialFen))}</h1>}
      <main className={imageFile ? "board-content photo-content" : "board-content analysis-content"}>
        {imageFile ? <PhotoPosition file={imageFile} onContinue={namePosition} /> : editor}
      </main>
    </> : <Dialog title="Set up position" className="setup-dialog" onClose={onClose} onBack={onSources} backLabel="New position">
      {editor}
    </Dialog>}
    {review && <Dialog title="Review position" className="review-dialog" onClose={() => setReview(null)}>
      <PositionQuestions {...review} orientation={orientation} onContinue={fen => namePosition(fen, orientation)} />
    </Dialog>}
    {candidate && <Dialog title="New position" className="position-dialog" onClose={cancelName} dismissible={!saving}>
      {alert}
      <PositionTitle fen={candidate.fen} side={candidate.side} title={title} onChange={setTitle} disabled={saving} />
      <TagPicker value={chosen} options={tags} disabled={saving} onChange={async next => setChosen(next)} onDraft={setDraft} />
      <footer className="position-actions">
        <button className="filled-button wide" disabled={!isNative || busy || saving} onClick={() => void savePosition()}>
          {saving && <LoaderCircle size={17} className="spin" />}{t("Save position")}
        </button>
      </footer>
    </Dialog>}
  </>;
}
