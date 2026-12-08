import { createContext, useContext, useMemo } from "react";
import type { Settings } from "./api";
import es from "./locales/es.json";
import ca from "./locales/ca.json";
import de from "./locales/de.json";
import fr from "./locales/fr.json";
import it from "./locales/it.json";
import pt from "./locales/pt.json";

export type Language = Settings["outputLanguage"];
export const LanguageContext = createContext<Language>("en");
export const languageNames: Record<Language, string> = {
  en: "English", es: "Español", ca: "Català", de: "Deutsch",
  fr: "Français", it: "Italiano", pt: "Português",
};

// English source strings are keys; every catalogue must cover the same interface.
export const translations = { es, ca, de, fr, it, pt } satisfies
  Record<Exclude<Language, "en">, Record<keyof typeof es, string>>;

export function translator(language: Language) {
  return (source: string, values: Record<string, string | number> = {}): string => {
    const catalogue = language === "en" ? undefined : translations[language];
    const translated = catalogue && Object.prototype.hasOwnProperty.call(catalogue, source)
      ? catalogue[source as keyof typeof es] : source;
    return translated.replace(/\{(\w+)\}/g, (match, key: string) => String(values[key] ?? match));
  };
}

export function useTranslation() {
  const language = useContext(LanguageContext);
  return useMemo(() => translator(language), [language]);
}
