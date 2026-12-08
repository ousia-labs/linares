import {useId, useRef, useState} from "react";
import {Plus, X} from "lucide-react";
import {errorText} from "../api";
import {resolveTags, type TagSelection} from "./tags";
import {useTranslation} from "../i18n";

interface Props {
  value: string[];
  onChange: (value: string[]) => Promise<void>;
  options: string[];
  disabled?: boolean;
}

export function TagPicker({value, onChange, options, disabled}: Props) {
  const t = useTranslation();
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  const pending = useRef(false);
  const id = useId();
  const existing = options.filter((tag) => !value.includes(tag));

  async function commit(selection: TagSelection, clearDraft = false) {
    if (disabled || pending.current) return;
    pending.current = true;
    try {
      const next = resolveTags(selection, options);
      if (JSON.stringify(next) !== JSON.stringify(value)) await onChange(next);
      if (clearDraft) setDraft("");
      setError("");
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      pending.current = false;
    }
  }

  return <fieldset className="tag-picker" disabled={disabled} aria-label={t("Tags")} aria-busy={disabled}>
    {!!value.length && <div className="chosen-tags" role="group" aria-label={t("Selected tags")}>
      {value.map((tag) => <button type="button" className="chosen-tag" key={tag} aria-label={t("Remove tag {tag}", {tag})} title={t("Remove tag {tag}", {tag})} onClick={() => void commit({selected: value.filter(item => item !== tag), draft: ""})}>
        <span>{tag}</span><X size={14} aria-hidden="true" />
      </button>)}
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
        onChange={(event) => {setDraft(event.target.value); setError("");}}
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
      <div className="tag-option-group" role="group" aria-label={t("Suggested tags")}>
        {existing.map((tag) => <button type="button" className="suggested-tag" key={tag} aria-label={t("Add tag {tag}", {tag})} title={t("Add tag {tag}", {tag})} onClick={() => void commit({selected: [...value, tag], draft: ""})}>
          <span>{tag}</span><Plus size={14} aria-hidden="true" />
        </button>)}
      </div>
    </div>}
  </fieldset>;
}
