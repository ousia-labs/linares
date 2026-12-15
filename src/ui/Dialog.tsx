import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, X } from "lucide-react";
import { useTranslation } from "../i18n";

export function Dialog({ title, children, onClose, onBack, backLabel = "Back to settings", className = "", hideTitle = false, dismissible = true }: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  onBack?: () => void;
  backLabel?: string;
  className?: string;
  hideTitle?: boolean;
  dismissible?: boolean;
}) {
  const t = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const drag = useRef<{id: number; x: number; y: number} | null>(null);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const requestClose = () => {
    if (dismissible) onClose();
  };
  useLayoutEffect(() => {
    const dialog = ref.current;
    const previousFocus = document.activeElement;
    dialog?.showModal();
    dialog?.focus({ preventScroll: true });
    return () => {
      dialog?.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, []);
  useLayoutEffect(() => {
    ref.current?.focus({preventScroll: true});
    ref.current?.querySelector(".sheet-body")?.scrollTo(0, 0);
  }, [title]);
  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      className={`${className}${dragging ? " sheet-dragging" : ""}`}
      style={{transform: offset ? `translateY(${offset}px)` : undefined}}
      aria-label={hideTitle ? t(title) : undefined}
      aria-labelledby={hideTitle ? undefined : titleId}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <div className="sheet-content">
        <div className="sheet-drag-area"
          onPointerDown={(event) => {
            if (!dismissible || !event.isPrimary || event.button !== 0 || (event.target as Element).closest("button")) return;
            drag.current = {id: event.pointerId, x: event.clientX, y: event.clientY};
            event.currentTarget.setPointerCapture(event.pointerId);
            setDragging(true);
          }}
          onPointerMove={(event) => {
            if (drag.current?.id !== event.pointerId) return;
            const dy = event.clientY - drag.current.y;
            setOffset(dy > Math.abs(event.clientX - drag.current.x) * 1.5 ? dy : 0);
          }}
          onPointerUp={(event) => {
            if (drag.current?.id !== event.pointerId) return;
            const dy = event.clientY - drag.current.y;
            const shouldClose = dy >= 96 && dy > Math.abs(event.clientX - drag.current.x) * 1.5;
            drag.current = null;
            setDragging(false);
            setOffset(0);
            if (shouldClose) requestClose();
          }}
          onLostPointerCapture={() => {drag.current = null; setDragging(false); setOffset(0);}}
          onPointerCancel={() => {drag.current = null; setDragging(false); setOffset(0);}}
        >
          <div className="sheet-grabber" aria-hidden="true" />
          <header className={`sheet-header${hideTitle ? " titleless" : ""}`}>
            {onBack && <button className="icon-button sheet-back" aria-label={t(backLabel)} onClick={onBack}><ChevronLeft size={22} /></button>}
            {!hideTitle && <h2 id={titleId}>{t(title)}</h2>}
            <button className="icon-button" disabled={!dismissible} aria-label={t("Close")} onClick={requestClose}>
              <X size={19} />
            </button>
          </header>
        </div>
        <div className="sheet-body">
          {children}
        </div>
      </div>
    </dialog>
  );
}
