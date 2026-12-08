import { useRef, useState } from "react";
import { call, errorText, type Auth, type Bootstrap, type Model, type Settings } from "../api";

const disconnected: Auth = { connected: false, sharing: false, email: null };

export function useSettings(onError: (error: string) => void) {
  const [settings, setSettings] = useState<Settings>({ enginePath: "", model: "", outputLanguage: "en", theme: "green", showBestMove: false });
  const current = useRef(settings);
  const locked = useRef(false);
  const [saving, setSaving] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [auth, setAuth] = useState<Auth>(disconnected);
  const [models, setModels] = useState<Model[]>([]);

  function apply(next: Settings) {
    current.current = next;
    setSettings(next);
  }

  async function initialize(data: Bootstrap) {
    apply({ ...data.settings, outputLanguage: data.settings.outputLanguage ?? "en", theme: data.settings.theme ?? "green", showBestMove: data.settings.showBestMove ?? false });
    refreshAuth(data);
    if (data.auth?.sharing) setModels(await call("list_models"));
  }

  function refreshAuth(data: Bootstrap) {
    if (locked.current) return;
    setAuth(data.auth ?? disconnected);
    if (data.authError) onError(data.authError);
  }

  async function save(next: Settings) {
    const previous = current.current;
    apply(next);
    setSaving(true);
    try {
      await call("save_settings", next);
    } catch (error) {
      apply(previous);
      throw error;
    } finally {
      setSaving(false);
    }
  }

  async function update(patch: Partial<Settings>) {
    if (locked.current) return;
    locked.current = true;
    onError("");
    try {
      await save({ ...current.current, ...patch });
    } catch (error) {
      onError(errorText(error));
    } finally {
      locked.current = false;
    }
  }

  async function connect() {
    if (locked.current) return;
    locked.current = true;
    setConnecting(true);
    onError("");
    try {
      const account = await call("connect_chatgpt");
      setAuth(account);
      if (account.sharing) {
        const available = await call("list_models");
        setModels(available);
        const model = available.some(item => item.id === current.current.model)
          ? current.current.model : available[0]?.id ?? "";
        await save({ ...current.current, model });
      }
    } catch (error) {
      onError(errorText(error));
    } finally {
      locked.current = false;
      setConnecting(false);
    }
  }

  async function disconnect() {
    if (locked.current) return;
    locked.current = true;
    setConnecting(true);
    onError("");
    try {
      await call("disconnect_chatgpt");
      setAuth(disconnected);
      setModels([]);
    } catch (error) {
      onError(errorText(error));
    } finally {
      locked.current = false;
      setConnecting(false);
    }
  }

  return { settings, auth, models, saving, pending: saving || connecting, connecting, initialize, refreshAuth, update, connect, disconnect };
}
