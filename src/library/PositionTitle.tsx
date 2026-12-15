import type { PlayerSide, Thread } from "../api";
import { SketchPencil } from "../art/Sketches";
import { useTranslation } from "../i18n";
import { defaultTitle } from "./positions";
import { BoardThumbnail } from "./BoardThumbnail";

export function PositionHeading({thread, disabled, onEdit}: {
  thread: Thread;
  disabled: boolean;
  onEdit: (thread: Thread) => void;
}) {
  const t = useTranslation();
  const title = thread.title || t(defaultTitle(thread.initialFen));
  return <h1 className="screen-title position-heading" aria-label={title}>
    <button aria-label={t("Edit position")} aria-description={title} aria-haspopup="dialog"
      title={t("Edit position")} disabled={disabled} onClick={() => onEdit(thread)}>
      <span>{title}</span><SketchPencil />
    </button>
  </h1>;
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
    {onChange ? <label>
      <input value={title} aria-label={t("Position title")} placeholder={t(defaultTitle(fen))}
        maxLength={60} disabled={disabled} enterKeyHint="done"
        onChange={event => onChange(event.target.value)}
        onKeyDown={event => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }} />
      <SketchPencil />
    </label> : <strong>{title || t(defaultTitle(fen))}</strong>}
  </div>;
}
