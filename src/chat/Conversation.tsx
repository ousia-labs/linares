import type { RefObject } from "react";
import { ArrowUp, Square } from "lucide-react";
import { call, errorText, type Message, type Thread } from "../api";
import { BoardThumbnail } from "../library/BoardThumbnail";
import { MessageContent } from "./MessageContent";
import { useTranslation } from "../i18n";
import type { Variation } from "../board/variation";

function ThinkingMark() {
  return <svg className="thinking-mark" viewBox="0 0 128 128" aria-hidden="true">
    <g className="corner-tiles">
      <path d="M24 22h36v36H24z" />
      <path d="M68 66h36v36H68z" />
      <path className="corner-accent" d="M24 66h36v36H24z" />
    </g>
  </svg>;
}

export function Conversation({ active, messages, question, setQuestion, busy, canSend, sharing, analysisAvailable, discussion, end, setComposerFocused, send, onExplore, onVariation, onError }: {
  active: Thread;
  messages: Message[];
  question: string;
  setQuestion: (value: string) => void;
  busy: boolean;
  canSend: boolean;
  sharing: boolean;
  analysisAvailable: boolean;
  discussion: RefObject<HTMLDivElement | null>;
  end: RefObject<HTMLDivElement | null>;
  setComposerFocused: (value: boolean) => void;
  send: () => Promise<void>;
  onExplore: () => void;
  onVariation: (line: Variation) => void;
  onError: (error: string) => void;
}) {
  const t = useTranslation();
  return (
    <main className="chat-view">
      <button className="position-marker" onClick={onExplore} aria-label={t("Explore starting position")}>
        <span className="mini-ranks" aria-hidden="true">{[8, 7, 6, 5, 4, 3, 2, 1].map(rank => <span key={rank}>{rank}</span>)}</span>
        <BoardThumbnail fen={active.initialFen} id="analysis-position" />
        <span className="mini-files" aria-hidden="true">{[..."abcdefgh"].map(file => <span key={file}>{file}</span>)}</span>
      </button>
      <div className="timeline" ref={discussion}>
        {messages.map(message => <article key={message.id} className={`message ${message.role}`}>
          <div className="message-body"><MessageContent message={message} onVariation={onVariation} onError={onError} /></div>
          {message.error && <div className="message-error" role="status">{message.status === "cancelled" ? t("Stopped") : t(message.error)}</div>}
          {message.id === "streaming" && <div className="thinking" role="status" aria-label={t("Thinking")}><ThinkingMark /></div>}
        </article>)}
        <div ref={end} />
      </div>

      <div className="composer-area">
        <form className="composer" onSubmit={(event) => { event.preventDefault(); void send(); }}>
          <textarea
            aria-label={t("Message")}
            placeholder={t(!analysisAvailable ? "Engine unavailable in this mobile build" : sharing ? "Ask about this position" : "Connect ChatGPT in Settings")}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            onFocus={() => setComposerFocused(true)}
            onBlur={() => setComposerFocused(false)}
            disabled={busy || !canSend}
            maxLength={20000}
            rows={1}
          />
          {busy ? (
            <button type="button" className="send-button" aria-label={t("Stop response")} onPointerDown={(event) => event.preventDefault()} onClick={() => void call("stop_turn", { threadId: active.id }).catch((failure) => onError(errorText(failure)))}><Square size={12} fill="currentColor" /></button>
          ) : (
            <button type="submit" className="send-button" aria-label={t("Send message")} onPointerDown={(event) => event.preventDefault()} disabled={!canSend || !question.trim()}><ArrowUp size={19} /></button>
          )}
        </form>
      </div>
    </main>
  );
}
