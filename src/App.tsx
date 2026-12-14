import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Camera, ChevronLeft, Grid3X3, Image as ImageIcon, Minus, Plus, Settings as SettingsIcon, Trash2, X } from "lucide-react";
import { call, isNative, errorText, type PlayerSide, type Thread } from "./api";
import { EMPTY, START } from "./board/board";
import { BoardFlow, type BoardView } from "./board/BoardFlow";
import { Conversation } from "./chat/Conversation";
import { useConversation } from "./chat/useConversation";
import { SettingsDialog } from "./settings/SettingsDialog";
import { useSettings } from "./settings/useSettings";
import { useAppearance } from "./settings/useAppearance";
import { Dialog } from "./ui/Dialog";
import { BoardThumbnail } from "./library/BoardThumbnail";
import { PositionButton } from "./library/PositionButton";
import { TagPicker } from "./library/TagPicker";
import { matchesTags, recentTags, visibleTags } from "./library/positions";
import type { Variation } from "./board/variation";
import { LanguageContext, translator } from "./i18n";
import "./App.css";

function App() {
  const [screen, setScreen] = useState<"home" | "analysis">("home");
  const [threads, setThreads] = useState<Thread[]>([]);
  const [analysisAvailable, setAnalysisAvailable] = useState(true);
  const [platform, setPlatform] = useState(window.__LINARES_PLATFORM__ ?? "");
  const [loading, setLoading] = useState(isNative);
  const [error, setError] = useState("");
  const preferences = useSettings(setError);
  const { settings, auth } = preferences;
  const t = translator(settings.outputLanguage);
  const appearanceState = useAppearance(platform, setError);
  const conversation = useConversation(refresh, setError);
  const { active, messages, question, setQuestion, busy, opening, applyDetail } = conversation;
  const [newOpen, setNewOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [boardView, setBoardView] = useState<BoardView | null>(null);
  const [editThread, setEditThread] = useState<Thread | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [sideFilter, setSideFilter] = useState<PlayerSide | null>(null);
  const [tagsExpanded, setTagsExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [composerFocused, setComposerFocused] = useState(false);
  const initial = useRef(false);
  const discussion = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const previewScroll = useRef<number | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => {
    document.documentElement.lang = settings.outputLanguage;
  }, [settings.outputLanguage]);

  useEffect(() => {
    const viewport = window.visualViewport;
    const resize = () => {
      // iOS reports inset content height; CSS already reserves the safe areas.
      const fullHeight = platform === "ios" ? window.outerHeight : window.innerHeight;
      const height = viewport && window.innerHeight - viewport.height > 150 ? viewport.height : fullHeight;
      document.documentElement.style.setProperty("--app-height", `${height}px`);
    };
    resize();
    viewport?.addEventListener("resize", resize);
    window.addEventListener("resize", resize);
    return () => {
      viewport?.removeEventListener("resize", resize);
      window.removeEventListener("resize", resize);
      document.documentElement.style.removeProperty("--app-height");
    };
  }, [platform]);

  async function refresh() {
    const data = await call("bootstrap");
    setThreads(data.threads);
    setAnalysisAvailable(data.analysisAvailable !== false);
    setPlatform(data.platform);
    preferences.refreshAuth(data);
    conversation.refreshThread(data.threads);
    return data;
  }

  async function selectThread(id: string) {
    if (await conversation.select(id)) setScreen("analysis");
  }

  async function createPosition(position: string, playerSide: PlayerSide) {
    const thread = await call("create_thread", { fen: position, tags: [], playerSide });
    setThreads((current) => [thread, ...current]);
    clearFilters();
    previewScroll.current = null;
    applyDetail({thread, messages: [], positions: []});
    setQuestion("");
    setScreen("analysis");
    return thread;
  }

  useEffect(() => {
    if (!isNative || initial.current) return;
    initial.current = true;
    void (async () => {
      const data = await refresh();
      setLoading(false);
      await preferences.initialize(data);
    })()
      .catch((failure) => setError(errorText(failure)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (isNative && !loading) void call("finish_launch").catch((failure) => setError(errorText(failure)));
  }, [loading]);

  const tags = useMemo(() => recentTags(threads), [threads]);
  const shownTags = visibleTags(tags, selectedTags, tagsExpanded);
  const bothSides = threads.some(thread => thread.playerSide !== threads[0].playerSide);
  const filtering = !!selectedTags.length || sideFilter !== null;

  function clearFilters() {
    setSelectedTags([]);
    setSideFilter(null);
  }

  useEffect(() => {
    setSelectedTags((current) => current.filter((tag) => tags.includes(tag)));
    if (!bothSides) setSideFilter(null);
  }, [tags, bothSides]);

  function openBoard(thread: Thread | null, position: string, imageFile?: File, variation?: Variation) {
    setError("");
    previewScroll.current = discussion.current?.scrollTop ?? null;
    setBoardView({ thread, fen: position, imageFile, variation });
    setNewOpen(false);
  }

  useEffect(() => {
    if (screen === "analysis") end.current?.scrollIntoView({ block: "end" });
  }, [busy, screen, messages.length]);

  useLayoutEffect(() => {
    if (!boardView && discussion.current && previewScroll.current !== null) {
      discussion.current.scrollTop = previewScroll.current;
      previewScroll.current = null;
    }
  }, [boardView]);

  const openVariation = useCallback((line: Variation) => {
    openBoard(active, line.positions[0], undefined, line);
  }, [active]);

  function pickImage(file?: File) {
    if (!file || (!file.type.startsWith("image/") && !(platform === "ios" && /\.(heic|heif)$/i.test(file.name)))) return;
    if (file.size > 20 * 1024 * 1024) {
      setError("Choose an image smaller than 20 MB.");
      return;
    }
    openBoard(null, EMPTY, file);
  }

  const filteredThreads = threads.filter(thread =>
    (!sideFilter || thread.playerSide === sideFilter) && matchesTags(thread, selectedTags));
  const canSend = isNative && analysisAvailable && auth.sharing && !!settings.model && !!active && !loading;
  const mobile = isNative && (platform === "android" || platform === "ios");
  const alert = error && <div className="error-banner" role="alert"><span>{t(error)}</span><button className="icon-button small" aria-label={t("Dismiss error")} onClick={() => setError("")}><X size={15} /></button></div>;

  function editPosition(thread: Thread) {
    setEditThread(thread);
    setDeleteConfirm(false);
    setError("");
  }

  return (
    <LanguageContext.Provider value={settings.outputLanguage}>
    {loading && <div className="launch-splash" role="status" aria-label={t("Opening")}>
      <svg className="launch-logo" viewBox="0 0 128 128" aria-hidden="true">
        <path d="M24 22h36v36H24z" />
        <path d="M68 66h36v36H68z" />
        <path className="launch-blue" d="M24 66h36v36H24z" />
      </svg>
    </div>}
    <div className={`ios-app ${boardView ? "board-screen" : ""} ${composerFocused ? "keyboard-open" : ""}`} data-theme={settings.theme} inert={loading}>
      {boardView ? <BoardFlow boardView={boardView} settings={settings} settingsPending={preferences.pending}
        analysisAvailable={analysisAvailable} busy={busy} alert={alert} onSettingsChange={preferences.update}
        onOpenSettings={() => setSettingsOpen(true)} onCreate={createPosition}
        onClose={() => setBoardView(null)} onError={setError} /> : <>
      <header className={`mobile-header ${screen === "home" ? "home-header" : ""}`}>
        {screen !== "home" &&
          <button className="icon-button" aria-label={t("Back to positions")} title={t("Back to positions")} onClick={() => {setScreen("home"); setComposerFocused(false);}}><ChevronLeft size={24} /></button>
        }
        <button className="icon-button" title={t("Settings")} aria-label={t("Settings")} onClick={() => {setError(""); setSettingsOpen(true);}}><SettingsIcon size={20} /></button>
      </header>
      {!editThread && !settingsOpen && alert}

      {screen === "analysis" && active ? (
        <Conversation active={active} messages={messages} question={question} setQuestion={setQuestion}
          busy={busy} canSend={canSend} sharing={auth.sharing} analysisAvailable={analysisAvailable}
          discussion={discussion} end={end} setComposerFocused={setComposerFocused} send={() => conversation.send(canSend)}
          onExplore={() => openBoard(active, active.initialFen)} onVariation={openVariation} onError={setError} />
      ) : (
        <>
        <section className="library-heading" aria-label={t("Position filters")}>
          {(bothSides || !!tags.length) && <div className="tag-controls">
            {tags.length > 5 && <button className="icon-button tag-expand" aria-label={t(tagsExpanded ? "Show fewer tags" : "Show all tags")} title={t(tagsExpanded ? "Show fewer tags" : "Show all tags")} aria-expanded={tagsExpanded} aria-controls="tag-filters" onClick={() => setTagsExpanded((value) => !value)}>{tagsExpanded ? <Minus size={18} /> : <Plus size={18} />}</button>}
            <div className={`tag-filters ${tagsExpanded ? "expanded" : ""}`} id="tag-filters" role="group" aria-label={t("Filter by tags")}>
              {bothSides && (["white", "black"] as const).map(side =>
                <button key={side} className="tag-filter" aria-pressed={sideFilter === side}
                  onClick={() => setSideFilter(current => current === side ? null : side)}>
                  {side === "white" ? t("As White") : t("As Black")}
                </button>)}
              {shownTags.map((tag) => <button key={tag} className="tag-filter" aria-pressed={selectedTags.includes(tag)} onClick={() => setSelectedTags((current) => current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag])}>{tag}</button>)}
            </div>
            <div className="tag-actions">
              {filtering && <button className="icon-button small" aria-label={t("Clear tag filters")} title={t("Clear tag filters")} onClick={clearFilters}><X size={16} /></button>}
            </div>
          </div>}
        </section>
        <main className="positions-view" aria-busy={loading || opening}>
          <div className="positions-list">
            {!filteredThreads.length && <div className="empty-state compact"><h2>{t(loading ? "Opening" : filtering ? "No matching positions" : "No positions yet")}</h2>{filtering && <button className="plain-button" onClick={clearFilters}>{t("Clear filters")}</button>}</div>}
            {filteredThreads.map((thread, index) => (
              <article className="position-row" key={thread.id}>
                <PositionButton thread={thread} number={index + 1}
                  disabled={opening || (busy && active?.id !== thread.id)} editable={!busy && !opening}
                  onOpen={() => void selectThread(thread.id)} onEdit={() => editPosition(thread)} />
              </article>
            ))}
          </div>
        </main>
        <footer className="home-footer"><button className="filled-button neutral-action wide" aria-label={t("New position")} title={t("New position")} disabled={loading || busy || opening} onClick={() => {setError(""); setNewOpen(true);}}><Plus size={24} /></button></footer>
        </>
      )}
      </>}

      <input ref={imageInput} data-testid="library-photo-input" className="hidden-input" type="file" accept={platform === "ios" ? "image/*,.heic,.heif" : "image/*"} onChange={(event) => {pickImage(event.target.files?.[0]); event.target.value = "";}} />
      {mobile && <input ref={cameraInput} data-testid="camera-photo-input" className="hidden-input" type="file" accept="image/*" capture="environment" onChange={(event) => {pickImage(event.target.files?.[0]); event.target.value = "";}} />}

      {newOpen && (
        <Dialog title="New position" onClose={() => setNewOpen(false)} className="action-sheet">
          {alert}
          <div className="new-position-actions">
            {mobile && <button data-testid="take-photo" onClick={() => cameraInput.current?.click()}><span className="action-icon"><Camera size={21} /></span><span><strong>{t("Take photo")}</strong></span><ChevronLeft className="forward" size={18} /></button>}
            <button onClick={() => imageInput.current?.click()}><span className="action-icon"><ImageIcon size={21} /></span><span><strong>{t("Photo library")}</strong></span><ChevronLeft className="forward" size={18} /></button>
            <button onClick={() => openBoard(null, START)}><span className="action-icon"><Grid3X3 size={21} /></span><span><strong>{t("Set up position")}</strong></span><ChevronLeft className="forward" size={18} /></button>
          </div>
        </Dialog>
      )}

      {editThread && (
        <Dialog title={deleteConfirm ? "Delete position" : "Position"} hideTitle className="position-dialog" dismissible={!saving} onClose={() => setEditThread(null)}>
          {alert}
          <div className="position-preview"><BoardThumbnail fen={editThread.initialFen} orientation={editThread.playerSide} id="editing-position" /></div>
          <div hidden={deleteConfirm}>
            <TagPicker value={editThread.tags} options={tags} disabled={saving} onChange={async (next) => {
              setSaving(true);
              setError("");
              try {
                await call("update_thread", {id: editThread.id, tags: next});
                setEditThread({...editThread, tags: next});
                setThreads(current => current.map(thread => thread.id === editThread.id ? {...thread, tags: next} : thread));
                await refresh().catch(failure => setError(errorText(failure)));
              } finally {
                setSaving(false);
              }
            }} />
            <footer className="position-actions">
              <button type="button" className="danger-button wide" disabled={saving} onClick={() => {setError(""); setDeleteConfirm(true);}}><Trash2 size={16} />{t("Delete position")}</button>
            </footer>
          </div>
          {deleteConfirm && <div className="delete-position-confirmation">
            <p>{t("Delete this position? Its discussion and saved variations will also be deleted.")}</p>
            <footer className="sheet-footer">
              <button className="plain-button" disabled={saving} onClick={() => {setError(""); setDeleteConfirm(false);}}>{t("Cancel")}</button>
              <button className="danger-button" disabled={saving} onClick={async () => {
                setSaving(true);
                setError("");
                try {
                  await call("delete_thread", { id: editThread.id });
                  await refresh();
                  if (active?.id === editThread.id) {
                    conversation.clear();
                    setScreen("home");
                  }
                  setEditThread(null);
                } catch (failure) {
                  setError(errorText(failure));
                } finally {
                  setSaving(false);
                }
              }}><Trash2 size={16} />{t("Delete position")}</button>
            </footer>
          </div>}
        </Dialog>
      )}

      {settingsOpen && <SettingsDialog preferences={preferences} appearanceState={appearanceState}
        busy={busy} analysisAvailable={analysisAvailable} alert={alert} onClose={() => setSettingsOpen(false)} />}
    </div>
    </LanguageContext.Provider>
  );
}

export default App;
