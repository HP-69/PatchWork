import { useSyncExternalStore } from "react";
import { readLocal, writeLocal } from "./storage";

export interface Settings {
  theme: "system" | "light" | "dark";
  /** Editor text size in pixels. */
  fontSize: number;
  wrapLines: boolean;
  /** What to show for Markdown. On narrow screens, "split" shows only the editor. */
  view: "write" | "split" | "preview";
  /** Scroll the preview along with the editor. */
  syncScroll: boolean;
  /** Editor's share of the width in the split view, in percent. */
  split: number;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: "system",
  fontSize: 15,
  wrapLines: true,
  view: "split",
  syncScroll: true,
  split: 50,
};

export const SETTINGS_KEY = "patchwork:settings";

let current: Settings | null = null;
const listeners = new Set<() => void>();

const getSettings = (): Settings =>
  (current ??= { ...DEFAULT_SETTINGS, ...readLocal<Partial<Settings>>(SETTINGS_KEY) });

export function updateSettings(change: Partial<Settings>): void {
  current = { ...getSettings(), ...change };
  writeLocal(SETTINGS_KEY, current);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Preferences for this browser. The server render uses the defaults. */
export const useSettings = (): Settings =>
  useSyncExternalStore(subscribe, getSettings, () => DEFAULT_SETTINGS);
