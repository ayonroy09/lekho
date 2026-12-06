"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

export type ThemeMode = "light" | "dark";

export const THEME_STORAGE_KEY = "lekho-theme";
const THEME_EVENT = "lekho:theme-change";

function readDocumentTheme(): ThemeMode {
  if (typeof document === "undefined") return "light";
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function getServerTheme(): ThemeMode {
  return "light";
}

function subscribeTheme(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (event.key === THEME_STORAGE_KEY) {
      const next: ThemeMode = event.newValue === "dark" ? "dark" : "light";
      document.documentElement.dataset.theme = next;
      onChange();
    }
  };
  window.addEventListener(THEME_EVENT, onChange);
  window.addEventListener("storage", handleStorage);
  return () => {
    window.removeEventListener(THEME_EVENT, onChange);
    window.removeEventListener("storage", handleStorage);
  };
}

function applyTheme(next: ThemeMode) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // Ignore private-browsing storage restrictions.
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const theme = useSyncExternalStore(subscribeTheme, readDocumentTheme, getServerTheme);
  const isDark = theme === "dark";
  const label = isDark ? "লাইট থিম" : "ডার্ক থিম";
  const ariaLabel = isDark ? "লাইট থিমে যান" : "ডার্ক থিমে যান";

  function toggle() {
    applyTheme(isDark ? "light" : "dark");
  }

  return (
    <button
      id={compact ? undefined : "theme-toggle"}
      type="button"
      className={`theme-toggle${compact ? " theme-toggle--compact" : ""}`}
      onClick={toggle}
      aria-label={ariaLabel}
      aria-pressed={isDark}
      title={ariaLabel}
    >
      {isDark ? <Sun size={15} aria-hidden="true" /> : <Moon size={15} aria-hidden="true" />}
      {!compact && <span>{label}</span>}
    </button>
  );
}
