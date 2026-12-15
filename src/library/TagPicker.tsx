import {useId, useRef, useState} from "react";
import {Plus, X} from "lucide-react";
import {errorText} from "../api";
import {resolveTags, tagLabel, toggleTag, type TagSelection} from "./tags";
import {useTranslation} from "../i18n";

interface Props {
  value: string[];
  onChange: (value: string[]) => Promise<void>;
  options: string[];
  disabled?: boolean;
  onDraft?: (draft: string) => void;
}

export function TagPicker({value, onChange, options, disabled, onDraft}: Props) {
  const t = useTranslation();
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  function changeDraft(next: string) { setDraft(next); onDraft?.(next); }
  const pending = useRef(false);
  const id = useId();
  const existing = options.filter((tag) => !value.includes(tag));

  async function commit(selection: TagSelection, clearDraft = false) {
    if (disabled || pending.current) return;
    pending.current = true;
    try {
      const next = resolveTags(selection, options, t);
      if (JSON.stringify(next) !== JSON.stringify(value)) await onChange(next);
      if (clearDraft) changeDraft("");
      setError("");
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      pending.current = false;
    }
  }

  function tagButton(tag: string, selected: boolean) {
    const label = tagLabel(tag, t);
    const action = selected ? t("Remove tag {tag}", {tag: label}) : t("Add tag {tag}", {tag: label});
    const Icon = selected ? X : Plus;
    return <button type="button" className={selected ? "chosen-tag" : "suggested-tag"} key={tag}
      aria-label={action} title={action} onClick={() => void commit({selected: toggleTag(value, tag), draft: ""})}>
      <span>{label}</span><Icon size={14} aria-hidden="true" />
    </button>;
  }

  return <fieldset className="tag-picker" disabled={disabled} aria-label={t("Tags")} aria-busy={disabled}>
    <h3>{t("Tags")}</h3>
    {!!value.length && <div className="chosen-tags" role="group" aria-label={t("Selected tags")}>
      {value.map(tag => tagButton(tag, true))}
    </div>}
    <div className="tag-entry">
      <input
        aria-label={t("New tag")}
        aria-invalid={!!error}
        aria-describedby={error ? id : undefined}
        placeholder={t("New tag")}
        value={draft}
        maxLength={271}
        enterKeyHint="done"
        autoCapitalize="none"
        onChange={(event) => {changeDraft(event.target.value); setError("");}}
        onKeyDown={(event) => {
          if ((event.key === "Enter" || event.key === ",") && !event.nativeEvent.isComposing) {
            event.preventDefault();
            void commit({selected: value, draft}, true);
          }
        }}
      />
      <button type="button" className="icon-button" title={t("Add tag")} aria-label={t("Add tag")} disabled={!draft.trim()} onClick={() => void commit({selected: value, draft}, true)}><Plus size={19} /></button>
    </div>
    {error && <p id={id} className="inline-error" role="alert">{t(error)}</p>}
    {!!existing.length && <div className="tag-options">
      <h3>{t("Suggested tags")}</h3>
      <div className="tag-option-group" role="group" aria-label={t("Suggested tags")}>
        {existing.map(tag => tagButton(tag, false))}
      </div>
    </div>}
  </fieldset>;
}
