import { useCallback } from "react";
import { brl as rawBrl, brlShort as rawBrlShort } from "./calc";
import { usePrivacy } from "./privacy";

const MASK = "R$ •••";

export function useBrl() {
  const { privacy } = usePrivacy();
  return useCallback((n: number) => (privacy ? MASK : rawBrl(n)), [privacy]);
}

export function useBrlShort() {
  const { privacy } = usePrivacy();
  return useCallback((n: number) => (privacy ? MASK : rawBrlShort(n)), [privacy]);
}

export function useCompactBrl() {
  const { privacy } = usePrivacy();
  return useCallback(
    (v: number) => {
      if (privacy) return "•••";
      if (!Number.isFinite(v) || v === 0) return "0";
      const a = Math.abs(v);
      const sign = v < 0 ? "−" : "";
      if (a >= 1000) {
        const k = a / 1000;
        return `${sign}${k >= 10 ? Math.round(k) : k.toFixed(1).replace(".", ",")}k`;
      }
      return `${sign}${Math.round(a)}`;
    },
    [privacy],
  );
}
