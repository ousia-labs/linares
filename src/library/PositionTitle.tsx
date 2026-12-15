import { Pencil } from "lucide-react";
import type { PlayerSide } from "../api";
import { useTranslation } from "../i18n";
import { defaultTitle } from "./positions";
import { BoardThumbnail } from "./BoardThumbnail";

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
      <Pencil size={16} aria-hidden="true" />
    </label> : <strong>{title || t(defaultTitle(fen))}</strong>}
  </div>;
}
