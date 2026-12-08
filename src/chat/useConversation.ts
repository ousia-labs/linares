import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { call, isNative, errorText, type AgentEvent, type Message, type Thread, type ThreadDetail } from "../api";

export function useConversation(refresh: () => Promise<unknown>, onError: (error: string) => void) {
  const [active, setActive] = useState<Thread | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState(false);
  const activeId = useRef<string | null>(null);
  const selection = useRef(0);

  function applyDetail(detail: ThreadDetail) {
    setActive(detail.thread);
    activeId.current = detail.thread.id;
    setMessages(detail.messages);
  }

  function refreshThread(threads: Thread[]) {
    const current = threads.find(thread => thread.id === activeId.current);
    if (current) setActive(current);
  }

  function clear() {
    activeId.current = null;
    setActive(null);
    setMessages([]);
    setQuestion("");
  }

  async function select(id: string) {
    if (id === activeId.current) return true;
    if (busy) return false;
    const request = ++selection.current;
    setOpening(true);
    onError("");
    try {
      const detail = await call("get_thread", { id });
      if (request !== selection.current) return false;
      applyDetail(detail);
      setQuestion("");
      return true;
    } catch (failure) {
      onError(errorText(failure));
      return false;
    } finally {
      if (request === selection.current) setOpening(false);
    }
  }

  useEffect(() => {
    if (!isNative) return;
    let disposed = false;
    let remove: (() => void) | undefined;
    void listen<AgentEvent>("agent-event", ({ payload: event }) => {
      if (event.threadId !== activeId.current || event.kind !== "delta") return;
      setMessages(current => current.map(message =>
        message.id === "streaming" ? { ...message, content: message.content + event.text } : message,
      ));
    }).then(unlisten => {
      if (disposed) unlisten();
      else remove = unlisten;
    }).catch(failure => onError(errorText(failure)));
    return () => { disposed = true; remove?.(); };
  }, [onError]);

  async function send(canSend: boolean) {
    if (!active || !question.trim() || busy || !canSend) return;
    const id = active.id;
    const text = question.trim();
    const fen = active.fen;
    const common = { turnId: "pending", fen, status: "running", error: null, items: [], createdAt: Date.now(), usage: null };
    setMessages(current => [
      ...current,
      { ...common, id: "pending-user", role: "user", content: text },
      { ...common, id: "streaming", role: "assistant", content: "" },
    ]);
    setBusy(true);
    setQuestion("");
    onError("");
    try {
      await call("send_message", { threadId: id, text, fen });
    } catch (failure) {
      onError(errorText(failure));
      setQuestion(text);
    } finally {
      try {
        await refresh();
        const detail = await call("get_thread", { id });
        if (activeId.current === id) applyDetail(detail);
      } catch (failure) {
        onError(errorText(failure));
      }
      setBusy(false);
    }
  }

  return { active, messages, question, setQuestion, busy, opening, applyDetail, refreshThread, clear, select, send };
}
