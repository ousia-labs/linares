import { useCallback, useEffect, useRef } from "react";
import type { Thread } from "../api";
import { defaultTitle } from "./positions";
import { BoardThumbnail } from "./BoardThumbnail";
import { useTranslation } from "../i18n";

export function PositionButton({thread, number, disabled, editable, onOpen, onEdit}: {
  thread: Thread; number: number; disabled: boolean; editable: boolean;
  onOpen: () => void; onEdit: () => void;
}) {
  const t = useTranslation();
  const hold = useRef<{timer: ReturnType<typeof setTimeout>; x: number; y: number} | null>(null);
  const held = useRef(false);
  const cancelHold = useCallback(() => {
    if (hold.current) clearTimeout(hold.current.timer);
    hold.current = null;
  }, []);
  useEffect(() => {
    cancelHold();
    return cancelHold;
  }, [disabled, editable, cancelHold]);
  function edit() {
    cancelHold();
    if (!editable || held.current) return;
    held.current = true;
    onEdit();
  }
  return <button className="position-open" disabled={disabled}
    aria-label={t("Open position {number}", {number})} aria-description={thread.title || t(defaultTitle(thread.initialFen))}
    onPointerDown={(event) => {
      cancelHold();
      held.current = false;
      if (!editable || !event.isPrimary || event.button !== 0) return;
      hold.current = {x: event.clientX, y: event.clientY, timer: setTimeout(edit, 500)};
    }}
    onPointerMove={(event) => {
      if (hold.current && Math.hypot(event.clientX - hold.current.x, event.clientY - hold.current.y) > 10) {
        cancelHold();
        held.current = true;
      }
    }}
    onPointerUp={cancelHold} onPointerCancel={cancelHold} onPointerLeave={cancelHold}
    onClick={() => { if (!held.current) onOpen(); }}
    onContextMenu={(event) => {event.preventDefault(); edit();}}
    onKeyDown={(event) => {
      if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
        event.preventDefault();
        held.current = false;
        edit();
      } else if (event.key === "Enter" || event.key === " ") held.current = false;
    }}>
    <BoardThumbnail fen={thread.initialFen} orientation={thread.playerSide} id={`library-${thread.id}`} />
    <span className="position-title">{thread.title || t(defaultTitle(thread.initialFen))}</span>
  </button>;
}
