import { useCallback, useEffect, useState } from "react";

export type ThemeMode = "auto" | "light" | "dark";

const KEY = "ora:theme-mode";

/** Escuro automático entre 18h e 6h (horário local). */
export function isNightNow(d = new Date()) {
  const h = d.getHours();
  return h >= 18 || h < 6;
}

export function useAutoTheme() {
  const [mode, setMode] = useState<ThemeMode>("auto");
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem(KEY) as ThemeMode | null;
    if (stored === "light" || stored === "dark" || stored === "auto") setMode(stored);
  }, []);

  useEffect(() => {
    const apply = () => {
      const dark = mode === "auto" ? isNightNow() : mode === "dark";
      setIsDark(dark);
      document.documentElement.classList.toggle("dark", dark);
    };
    apply();
    if (mode !== "auto") return;
    const id = window.setInterval(apply, 60_000);
    return () => window.clearInterval(id);
  }, [mode]);

  const cycle = useCallback(() => {
    setMode((prev) => {
      const next: ThemeMode = prev === "auto" ? (isNightNow() ? "light" : "dark") : "auto";
      localStorage.setItem(KEY, next);
      return next;
    });
  }, []);

  return { mode, isDark, cycle };
}
