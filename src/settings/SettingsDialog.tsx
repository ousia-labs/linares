import { useState, type ReactNode } from "react";
import { Check, ChevronRight, LoaderCircle, Moon, Sun } from "lucide-react";
import { isNative, type Settings } from "../api";
import { languageNames, useTranslation } from "../i18n";
import { Dialog } from "../ui/Dialog";
import type { useSettings } from "./useSettings";
import type { useAppearance } from "./useAppearance";

export function SettingsDialog({ preferences, appearanceState, busy, analysisAvailable, alert, onClose }: {
  preferences: ReturnType<typeof useSettings>;
  appearanceState: ReturnType<typeof useAppearance>;
  busy: boolean;
  analysisAvailable: boolean;
  alert: ReactNode;
  onClose: () => void;
}) {
  const t = useTranslation();
  const { settings, auth, models, saving, pending, connecting, update, connect, disconnect } = preferences;
  const { appearance, setAppearance, systemAppearance } = appearanceState;
  const [settingsPage, setSettingsPage] = useState<"Settings" | "Model" | "Language">("Settings");
  const modelOptions = settings.model && !models.some((model) => model.id === settings.model)
    ? [{id: settings.model, name: settings.model}, ...models]
    : models;
  const modelName = modelOptions.find((model) => model.id === settings.model)?.name || t("Choose model");
  return (
    <Dialog title={settingsPage} hideTitle dismissible={!saving} onClose={onClose} onBack={settingsPage === "Settings" ? undefined : () => setSettingsPage("Settings")} className="settings-dialog">
      {alert}
      {settingsPage === "Settings" && <>
      {!analysisAvailable && <p className="recognition-status" role="status">{t("Engine-backed chat is not available in this mobile build.")}</p>}
      <div className="settings-section">
        <div className="settings-account">
          <span>{auth.email || t("ChatGPT not connected")}</span>
          <button className="settings-account-button" disabled={!isNative || busy || pending || (!auth.connected && !analysisAvailable)} onClick={() => void (auth.connected ? disconnect() : connect())}>
            {connecting && <LoaderCircle size={15} className="spin" />}{t(auth.connected ? "Disconnect ChatGPT" : "Connect ChatGPT")}
          </button>
        </div>
      </div>
      {!systemAppearance && <div className="settings-section">
        <fieldset className="settings-choice-options" aria-label={t("Appearance")}>
          {(["light", "dark"] as const).map((value) => <label key={value}>
            <input type="radio" name="appearance" aria-label={t(value === "light" ? "Light" : "Dark")} checked={appearance === value} onChange={() => setAppearance(value)} />
            <span aria-hidden="true">{value === "light" ? <Sun size={18} /> : <Moon size={18} />}</span>
          </label>)}
        </fieldset>
      </div>}
      <div className="settings-section">
        <fieldset className="settings-choice-options" aria-label={t("Board colour")}>
          {(["green", "blue"] as const).map((theme) => <label key={theme}>
            <input type="radio" name="board-colour" aria-label={t(theme === "green" ? "Green" : "Blue")} disabled={pending} checked={settings.theme === theme} onChange={() => void update({theme})} />
            <span className={`board-colour-option ${theme}`} aria-hidden="true" />
          </label>)}
        </fieldset>
      </div>
      <div className="settings-section settings-list">
        <button className="settings-row" disabled={!auth.sharing || busy || pending} aria-label={`${t("Model")}: ${modelName}`} onClick={() => setSettingsPage("Model")}>
          <span>{t("Model")}</span><strong>{modelName}</strong><ChevronRight size={17} />
        </button>
        <button className="settings-row" disabled={!isNative || busy || pending} aria-label={`${t("Language")}: ${languageNames[settings.outputLanguage]}`} onClick={() => setSettingsPage("Language")}>
          <span>{t("Language")}</span><strong>{languageNames[settings.outputLanguage]}</strong><ChevronRight size={17} />
        </button>
      </div>
      </>}
      {settingsPage === "Model" && <div className="choice-list" role="radiogroup" aria-label={t("Model")}>
        {modelOptions.map((model) => <button key={model.id} disabled={pending} role="radio" aria-checked={settings.model === model.id} onClick={() => {setSettingsPage("Settings"); void update({model: model.id});}}><span>{model.name}</span>{settings.model === model.id && <Check size={18} />}</button>)}
        {!modelOptions.length && <p className="choice-empty">{t("No models available.")}</p>}
      </div>}
      {settingsPage === "Language" && <div className="choice-list" role="radiogroup" aria-label={t("Language")}>
        {(Object.entries(languageNames) as [Settings["outputLanguage"], string][]).map(([value, name]) => <button key={value} disabled={pending} role="radio" aria-checked={settings.outputLanguage === value} onClick={() => {setSettingsPage("Settings"); void update({outputLanguage: value});}}><span>{name}</span>{settings.outputLanguage === value && <Check size={18} />}</button>)}
      </div>}
    </Dialog>
  );
}
