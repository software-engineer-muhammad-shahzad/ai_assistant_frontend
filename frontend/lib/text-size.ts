/**
 * "Text size" in the user menu. The choice scales the root font size, so the whole app (text and spacing) grows or
 * shrinks with it. Stored in localStorage; the first paint is handled by THEME_INIT_SCRIPT (lib/theme-script.ts) and
 * the sizes themselves are in app/globals.css.
 */
import { useSyncExternalStore } from "react";

export const TEXT_SIZES = [
  { value: "smaller", label: "Smaller", percent: 90 },
  { value: "normal", label: "Normal", percent: 100 },
  { value: "larger", label: "Larger", percent: 115 },
] as const;

export type TextSize = (typeof TEXT_SIZES)[number]["value"];

const KEY = "text-size";
const listeners = new Set<() => void>();
let chosen: TextSize | null = null; // this tab's choice, also when the browser cannot store it

function stored(): TextSize {
  try {
    const value = localStorage.getItem(KEY);
    if (value === "smaller" || value === "larger") return value;
  } catch {
    /* storage unavailable */
  }
  return "normal";
}

const read = () => chosen ?? stored();

/** Put the stored size on the page (the same attribute the script in <head> sets). */
export function applyTextSize(size: TextSize = read()) {
  if (size === "normal") delete document.documentElement.dataset.textSize;
  else document.documentElement.dataset.textSize = size;
}

export function setTextSize(size: TextSize) {
  chosen = size;
  try {
    localStorage.setItem(KEY, size);
  } catch {
    /* the size just won't be remembered */
  }
  applyTextSize(size);
  listeners.forEach((l) => l());
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  // Changed in another tab.
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) {
      chosen = null;
      applyTextSize();
      onChange();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export const useTextSize = () => useSyncExternalStore<TextSize>(subscribe, read, () => "normal");
