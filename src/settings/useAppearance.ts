import { useLayoutEffect, useState } from "react";
import { call, isNative, errorText } from "../api";

export type Appearance = "light" | "dark";
const appearanceKey = "linares.appearance";

function initialAppearance(): Appearance {
  try {
    const stored = ["ios", "android"].includes(window.__LINARES_PLATFORM__ ?? "") ? null : localStorage.getItem(appearanceKey);
    if (stored === "light" || stored === "dark") return stored;
  } catch { /* Use the device appearance for this session. */ }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function useAppearance(platform: string, setError: (error: string) => void) {
  const [appearance, setAppearance] = useState<Appearance>(initialAppearance);
  const systemAppearance = platform === "ios" || platform === "android";
  useLayoutEffect(() => {
    if (!systemAppearance) return;
    const preference = window.matchMedia("(prefers-color-scheme: dark)");
    const followSystem = () => setAppearance(preference.matches ? "dark" : "light");
    followSystem();
    preference.addEventListener("change", followSystem);
    return () => preference.removeEventListener("change", followSystem);
  }, [systemAppearance]);

  useLayoutEffect(() => {
    document.documentElement.dataset.appearance = appearance;
    document.documentElement.style.colorScheme = appearance;
    if (systemAppearance || (isNative && !platform)) return;
    try { localStorage.setItem(appearanceKey, appearance); } catch { /* Keep this session's choice. */ }
    if (isNative) void call("set_appearance", {dark: appearance === "dark"}).catch((failure) => setError(errorText(failure)));
  }, [appearance, platform, systemAppearance]);
  return { appearance, setAppearance, systemAppearance };
}
