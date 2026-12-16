import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, LoaderCircle, Minus, Plus, Settings as SettingsIcon, X } from "lucide-react";
import { call, isNative, errorText, type PlayerSide, type Thread } from "./api";
import { EMPTY, START } from "./board/board";
import { BoardFlow, type BoardView } from "./board/BoardFlow";
import { Conversation } from "./chat/Conversation";
import { useConversation } from "./chat/useConversation";
import { SettingsDialog } from "./settings/SettingsDialog";
import { useSettings } from "./settings/useSettings";
import { useAppearance } from "./settings/useAppearance";
import { Dialog } from "./ui/Dialog";
import { PositionHeading, PositionTitle } from "./library/PositionTitle";
import { SourceIcon, SketchBin } from "./art/Sketches";
import { LaunchArtwork } from "./art/LaunchArtwork";
import rook from "../video/app/loading-rook.png";
import { PositionButton } from "./library/PositionButton";
import { TagPicker } from "./library/TagPicker";
import { matchesTags, recentTags, visibleTags } from "./library/positions";
import { colorTags, tagLabel, toggleTag } from "./library/tags";
import type { Variation } from "./board/variation";
import { LanguageContext, translator } from "./i18n";
import "./App.css";
import "./charcoal.css";

function App() {
  const [screen, setScreen] = useState<"home" | "analysis">("home");
  const [threads, setThreads] = useState<Thread[]>([]);
  const [analysisAvailable, setAnalysisAvailable] = useState(true);
  const [platform, setPlatform] = useState(window.__LINARES_PLATFORM__ ?? "");
  const [loading, setLoading] = useState(isNative);
  const nativeLaunch = window.__LINARES_PLATFORM__ === "ios" || window.__LINARES_PLATFORM__ === "android";
  const [error, setError] = useState("");
  const preferences = useSettings(setError);
  const { settings, auth } = preferences;
  const t = translator(settings.outputLanguage);
  const appearanceState = useAppearance(platform, setError);
  const conversation = useConversation(refresh, setError);
  const { active, messages, question, setQuestion, busy, opening, applyDetail } = conversation;
  const [newOpen, setNewOpen] = useState(false);
  const [pickingPhoto, setPickingPhoto] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [boardView, setBoardView] = useState<BoardView | null>(null);
  const [editThread, setEditThread] = useState<Thread | null>(null);
  const [title, setTitle] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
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

  async function createPosition(position: string, playerSide: PlayerSide, tags: string[], title: string) {
    const thread = await call("create_thread", { fen: position, tags, playerSide, ...(title && {title}) });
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
    const report = (failure: unknown) => setError(errorText(failure));
    if (!nativeLaunch) void call("finish_launch").catch(report);
    const reveal = nativeLaunch ? undefined : new Promise<void>(resolve => setTimeout(resolve, 450));
    void refresh()
      .then(data => {
        void preferences.initialize(data).catch(report);
        return reveal;
      })
      .catch(report)
      .finally(() => setLoading(false));
  }, []);

  // Both mobile platforms keep their native launch screen through the first render.
  useEffect(() => {
    if (!isNative || !nativeLaunch || loading) return;
    void call("finish_launch").catch(failure => setError(errorText(failure)));
  }, [nativeLaunch, loading]);

  const usedTags = useMemo(() => recentTags(threads), [threads]);
  const customTags = usedTags.filter(tag => !colorTags.includes(tag));
  const tags = [...colorTags, ...customTags];
  const shownTags = [...colorTags.filter(tag => usedTags.includes(tag)), ...visibleTags(customTags, selectedTags, tagsExpanded)];
  const tagStrip = useRef<HTMLDivElement>(null);
  const lastSelection = useRef<string[]>([]);
  useLayoutEffect(() => {
    const activeTag = selectedTags.find(tag => !lastSelection.current.includes(tag)) ?? selectedTags[selectedTags.length - 1];
    lastSelection.current = selectedTags;
    const strip = tagStrip.current;
    if (!strip || tagsExpanded) return;
    const chip = strip.children[shownTags.indexOf(activeTag)];
    if (!chip) strip.scrollLeft = 0;
    else chip.scrollIntoView({block: "nearest", inline: "nearest"});
  }, [selectedTags, tagsExpanded, screen, boardView]);
  const filtering = !!selectedTags.length;

  function clearFilters() {
    setSelectedTags([]);
  }

  useEffect(() => {
    setSelectedTags((current) => current.length ? current.filter(tag => usedTags.includes(tag)) : current);
    if (customTags.length <= 5) setTagsExpanded(false);
  }, [usedTags]);

  function openBoard(view: BoardView) {
    setError("");
    previewScroll.current = discussion.current?.scrollTop ?? null;
    setBoardView(view);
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
    openBoard({fen: line.positions[0], variation: line});
  }, []);

  function pickImage(file?: File) {
    if (!file || (!file.type.startsWith("image/") && !(platform === "ios" && /\.(heic|heif)$/i.test(file.name)))) return;
    if (file.size > 20 * 1024 * 1024) {
      setError("Choose an image smaller than 20 MB.");
      return;
    }
    openBoard({fen: EMPTY, imageFile: file});
  }

  async function openLibrary(button: HTMLButtonElement) {
    setError("");
    if (platform !== "ios") {
      imageInput.current?.click();
      return;
    }
    // WKWebView's file input always presents a source menu on iOS.
    setPickingPhoto(true);
    try {
      const photo = await call("pick_library_photo");
      // The sheet may have been closed while Photos downloaded an iCloud asset.
      if (photo && button.isConnected) openBoard({fen: EMPTY, imageFile: photo});
    } catch (failure) {
      if (button.isConnected) setError(errorText(failure));
    } finally {
      if (button.isConnected) setPickingPhoto(false);
    }
  }

  const filteredThreads = threads.filter(thread => matchesTags(thread, selectedTags));
  const currentPosition = screen === "analysis" && active ? threads.find(thread => thread.id === active.id) ?? active : null;
  const canSend = isNative && analysisAvailable && auth.sharing && !!settings.model && !!active && !loading;
  const mobile = isNative && (platform === "android" || platform === "ios");
  const alert = error && <div className="error-banner" role="alert"><span>{t(error)}</span><button className="icon-button small" aria-label={t("Dismiss error")} onClick={() => setError("")}><X size={15} /></button></div>;

  function editPosition(thread: Thread) {
    setTitle(thread.title ?? "");
    setEditThread(thread);
    setDeleteConfirm(false);
    setError("");
  }

  async function closeEditor() {
    if (!editThread || saving) return;
    if (title.trim() === (editThread.title ?? "")) { setEditThread(null); return; }
    setSaving(true);
    setError("");
    try {
      await call("update_thread", {id: editThread.id, title: title.trim()});
      setThreads(current => current.map(item => item.id === editThread.id ? {...item, title: title.trim()} : item));
      setEditThread(null);
      await refresh();
    } catch (failure) { setError(errorText(failure)); }
    finally { setSaving(false); }
  }

  return (
    <LanguageContext.Provider value={settings.outputLanguage}>
    {loading && !nativeLaunch && <div className="launch-splash" role="status" aria-label={t("Opening")}>
      <LaunchArtwork className="rook" image={rook} dark={appearanceState.appearance === "dark"} />
    </div>}
    <div className={`ios-app ${boardView ? "board-screen" : ""} ${composerFocused ? "keyboard-open" : ""}`} data-theme={settings.theme} inert={loading}>
      {boardView && <BoardFlow boardView={boardView} thread={currentPosition} onEdit={editPosition}
        tags={tags} settings={settings} settingsPending={preferences.pending}
        analysisAvailable={analysisAvailable} busy={busy} alert={editThread || settingsOpen ? null : alert} onSettingsChange={preferences.update}
        onOpenSettings={() => setSettingsOpen(true)} onCreate={createPosition}
        onSources={() => {setBoardView(null); setNewOpen(true);}} onClose={() => {setError(""); setBoardView(null);}} onError={setError} />}
      {(!boardView || (!currentPosition && !boardView.imageFile)) && <>
      <header className={`mobile-header ${screen === "home" ? "home-header" : ""}`}>
        {screen !== "home" &&
          <button className="icon-button" aria-label={t("Back to positions")} title={t("Back to positions")} onClick={() => {setScreen("home"); setComposerFocused(false);}}><ChevronLeft size={24} /></button>
        }
        <button className="icon-button" title={t("Settings")} aria-label={t("Settings")} onClick={() => {setError(""); setSettingsOpen(true);}}><SettingsIcon size={20} /></button>
      </header>
      {currentPosition
        ? <PositionHeading thread={currentPosition} disabled={!isNative || busy || opening} onEdit={editPosition} />
        : <h1 className="screen-title">{t("Positions")}</h1>}
      {!boardView && !editThread && !settingsOpen && !newOpen && alert}

      {currentPosition ? (
        <Conversation active={currentPosition} messages={messages} question={question} setQuestion={setQuestion}
          busy={busy} canSend={canSend} sharing={auth.sharing} analysisAvailable={analysisAvailable}
          discussion={discussion} end={end} setComposerFocused={setComposerFocused} send={() => conversation.send(canSend)}
          onExplore={() => openBoard({fen: currentPosition.initialFen})} onVariation={openVariation} onError={setError} />
      ) : (
        <>
        <section className="library-heading" aria-label={t("Position filters")}>
          {!!shownTags.length && <div className="tag-controls">
            {customTags.length > 5 && <button className="icon-button tag-expand" aria-label={t(tagsExpanded ? "Show fewer tags" : "Show all tags")} title={t(tagsExpanded ? "Show fewer tags" : "Show all tags")} aria-expanded={tagsExpanded} aria-controls="tag-filters" onClick={() => setTagsExpanded((value) => !value)}>{tagsExpanded ? <Minus size={18} /> : <Plus size={18} />}</button>}
            <div className={`tag-filters ${tagsExpanded ? "expanded" : ""}`} ref={tagStrip} id="tag-filters" role="group" aria-label={t("Filter by tags")}>
              {shownTags.map(tag => <button key={tag} className="tag-filter" aria-pressed={selectedTags.includes(tag)}
                onClick={() => setSelectedTags(current => toggleTag(current, tag))}>{tagLabel(tag, t)}</button>)}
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

      {platform !== "ios" && <input ref={imageInput} data-testid="library-photo-input" className="hidden-input" type="file" accept="image/*" onChange={(event) => {pickImage(event.target.files?.[0]); event.target.value = "";}} />}
      {mobile && <input ref={cameraInput} data-testid="camera-photo-input" className="hidden-input" type="file" accept="image/*" capture="environment" onChange={(event) => {pickImage(event.target.files?.[0]); event.target.value = "";}} />}

      {newOpen && (
        <Dialog title="New position" onClose={() => {setPickingPhoto(false); setNewOpen(false);}} className="action-sheet">
          {alert}
          <div className="new-position-actions" aria-busy={pickingPhoto}>
            {mobile && <button disabled={pickingPhoto} data-testid="take-photo" onClick={() => cameraInput.current?.click()}><span className="action-icon"><SourceIcon type="camera" /></span><span><strong>{t("Take photo")}</strong></span><ChevronLeft className="forward" size={18} /></button>}
            <button disabled={pickingPhoto} onClick={event => void openLibrary(event.currentTarget)}><span className="action-icon"><SourceIcon type="library" /></span><span><strong>{t("Photo library")}</strong></span>{pickingPhoto ? <LoaderCircle className="spin" size={18} /> : <ChevronLeft className="forward" size={18} />}</button>
            <button disabled={pickingPhoto} onClick={() => openBoard({fen: START})}><span className="action-icon"><SourceIcon type="setup" /></span><span><strong>{t("Set up position")}</strong></span><ChevronLeft className="forward" size={18} /></button>
          </div>
        </Dialog>
      )}

      {editThread && (
        <Dialog title={deleteConfirm ? "Delete position" : "Edit position"} className="position-dialog" dismissible={!saving} onClose={() => void closeEditor()}>
          {alert}
          <PositionTitle fen={editThread.initialFen} side={editThread.playerSide} title={title}
            disabled={saving} onChange={deleteConfirm ? undefined : setTitle} />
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
              <button type="button" className="danger-button wide" disabled={saving} onClick={() => {setError(""); setDeleteConfirm(true);}}><SketchBin />{t("Delete position")}</button>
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
                    setBoardView(null);
                    previewScroll.current = null;
                    setComposerFocused(false);
                    setScreen("home");
                  }
                  setEditThread(null);
                } catch (failure) {
                  setError(errorText(failure));
                } finally {
                  setSaving(false);
                }
              }}><SketchBin />{t("Delete position")}</button>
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
