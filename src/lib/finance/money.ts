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
