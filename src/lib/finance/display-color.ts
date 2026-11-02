import { useEffect, useState } from "react";

const hexToRgb = (hex: string): [number, number, number] => {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((ch) => ch + ch).join("") : h;
  const n = parseInt(full.slice(0, 6) || "000000", 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** No modo noturno, cores muito escuras (ex.: cartão preto) somem no fundo: clareia-as. */
export const displayColor = (hex: string, dark: boolean) => {
  if (!dark) return hex;
  const [r, g, b] = hexToRgb(hex);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  if (lum >= 80) return hex;
  const t = Math.max(0, Math.min(1, (110 - lum) / 110)) * 0.65;
  const mix = (v: number) => Math.round(v + (255 - v) * t);
  return `#${[mix(r), mix(g), mix(b)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
};

/** Detecta o tema escuro (classe .dark no <html>) mesmo quando ele muda sozinho. */
export function useIsDark() {
  const [isDark, setIsDark] = useState(false);
  useEffect(() => {
    const el = document.documentElement;
    const sync = () => setIsDark(el.classList.contains("dark"));
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(el, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);
  return isDark;
}
