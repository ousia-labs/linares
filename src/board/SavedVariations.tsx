import { useEffect, useId, useMemo, useState } from "react";
import { SketchBin } from "../art/Sketches";
import { ChevronDown } from "lucide-react";
import { call, errorText, type SavedVariation } from "../api";
import { parseVariation, type Variation } from "./variation";
import { useTranslation } from "../i18n";

export function useSavedVariations(threadId: string | undefined, onError: (error: string) => void) {
  const [rows, setRows] = useState<SavedVariation[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    setRows(null);
    setLoadError("");
    if (threadId) void call("list_variations", {threadId}).then(rows => {
      if (active) setRows(rows);
    }).catch(error => { if (active) setLoadError(errorText(error)); });
    return () => { active = false; };
  }, [threadId, reload]);
  const lines = useMemo(() => rows?.map(saved => ({...saved, variation: parseVariation(saved.fen, `#variation=${saved.moves.join(",")}`)})) ?? [], [rows]);

  async function save(fen: string, moves: string[]) {
    if (!threadId || busy) return;
    setBusy(true);
    onError("");
    try {
      const saved = await call("save_variation", {threadId, fen, moves});
      setRows(current => [saved, ...(current ?? []).filter(row => row.id !== saved.id)]);
    } catch (error) {
      onError(errorText(error));
    } finally { setBusy(false); }
  }

  async function remove(id: string) {
    if (!threadId || busy) return false;
    setBusy(true);
    onError("");
    try {
      await call("delete_variation", {threadId, id});
      setRows(current => current?.filter(row => row.id !== id) ?? []);
      return true;
    } catch (error) {
      onError(errorText(error));
      return false;
    } finally { setBusy(false); }
  }

  return { lines, busy, loaded: rows !== null, loadError, retry: () => setReload(count => count + 1), save, remove };
}

export function SavedVariations({ variations, onOpen }: {
  variations: ReturnType<typeof useSavedVariations>;
  onOpen: (line: Variation | null) => boolean;
}) {
  const t = useTranslation();
  const { lines: savedLines, busy, loadError: variationsError } = variations;
  const [variationsOpen, setVariationsOpen] = useState(false);
  const [deleteVariationId, setDeleteVariationId] = useState<string | null>(null);
  const variationsId = useId();
  return <>
      {!!savedLines.length && <section className="saved-variations">
        <button className="board-tags-button" aria-expanded={variationsOpen} aria-controls={variationsId} onClick={() => {setVariationsOpen(open => !open); setDeleteVariationId(null);}}>
          <span>{t("Variations")}</span><span className="tag-count">{savedLines.length}</span><ChevronDown size={18} className={variationsOpen ? "expanded-chevron" : ""} />
        </button>
        {variationsOpen && <ul className="saved-variations-list" id={variationsId}>
          {savedLines.map(saved => <li key={saved.id}>
            <div className="saved-variation-row">
              <button className="saved-variation-preview" title={saved.variation?.label} disabled={busy} onClick={() => { if (onOpen(saved.variation)) { setVariationsOpen(false); setDeleteVariationId(null); } }}>{saved.variation?.label ?? t("Unavailable variation")}</button>
              <button className="icon-button" title={t("Delete variation")} aria-label={t("Delete variation")} disabled={busy} onClick={() => setDeleteVariationId(saved.id)}><SketchBin /></button>
            </div>
            {deleteVariationId === saved.id && <div className="saved-variation-confirmation">
              <p>{t("Delete this saved variation?")}</p>
              <div className="sheet-footer"><button className="plain-button" disabled={busy} onClick={() => setDeleteVariationId(null)}>{t("Cancel")}</button><button className="danger-button" disabled={busy} onClick={async () => { if (await variations.remove(saved.id)) setDeleteVariationId(null); }}>{t("Delete")}</button></div>
            </div>}
          </li>)}
        </ul>}
      </section>}
      {variationsError && <div className="inline-error" role="alert">{t(variationsError)} <button className="plain-button" onClick={() => variations.retry()}>{t("Try again")}</button></div>}
  </>;
}
