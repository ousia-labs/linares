import { ChevronLeft } from "lucide-react";
import type { PlayerSide, Thread } from "../api";
import { SketchPencil } from "../art/Sketches";
import { useTranslation } from "../i18n";
import { BoardThumbnail } from "./BoardThumbnail";

export function PositionHeader({thread, disabled, onEdit, backLabel, onBack}: {
  thread: Thread;
  disabled: boolean;
  onEdit: (thread: Thread) => void;
  backLabel: string;
  onBack: () => void;
}) {
  const t = useTranslation();
  const edit = () => onEdit(thread);
  return <>
    <header className="mobile-header">
      <button className="icon-button" aria-label={backLabel} title={backLabel} onClick={onBack}><ChevronLeft size={24} /></button>
      <button className="icon-button edit-position" aria-label={t("Edit position")} aria-description={thread.title || undefined}
        aria-haspopup="dialog" title={t("Edit position")} disabled={disabled} onClick={edit}>
        <SketchPencil />
      </button>
    </header>
    {thread.title ? <h1 className="screen-title position-heading">
      <button aria-haspopup="dialog" title={t("Edit position")} disabled={disabled} onClick={edit}>
        <span>{thread.title}</span>
      </button>
    </h1> : <div className="screen-title position-heading" aria-hidden="true" />}
  </>;
}

interface Props {
  fen: string;
  side: PlayerSide;
  title: string;
  onChange?: (value: string) => void;
  disabled?: boolean;
}

export function PositionTitle({fen, side, title, onChange, disabled}: Props) {
  const t = useTranslation();
  return <div className="position-preview">
    <BoardThumbnail fen={fen} orientation={side} id="editing-position" />
    {onChange ? (
      <input value={title} aria-label={t("Position title")} placeholder={t("Title")}
        maxLength={60} disabled={disabled} enterKeyHint="done"
        onChange={event => onChange(event.target.value)}
        onKeyDown={event => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }} />
    ) : title && <strong>{title}</strong>}
  </div>;
}
