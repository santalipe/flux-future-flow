import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

const STORAGE_KEY = "finapp.privacy.v1";

let globalPrivacy = false;
const listeners = new Set<() => void>();

function getStoredPrivacy(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function setStoredPrivacy(value: boolean) {
  if (typeof window === "undefined") return;
  try {
    if (value) window.localStorage.setItem(STORAGE_KEY, "1");
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Armazenamento indisponível: falha silenciosa.
  }
}

function setGlobalPrivacy(value: boolean) {
  if (globalPrivacy === value) return;
  globalPrivacy = value;
  listeners.forEach((fn) => fn());
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getPrivacy() {
  return globalPrivacy;
}

interface PrivacyContextValue {
  privacy: boolean;
  togglePrivacy: () => void;
}

const PrivacyContext = createContext<PrivacyContextValue | null>(null);

export function PrivacyProvider({ children }: { children: ReactNode }) {
  const [privacy, setPrivacy] = useState(() => {
    const stored = getStoredPrivacy();
    globalPrivacy = stored;
    return stored;
  });

  useEffect(() => {
    const unsubscribe = subscribe(() => setPrivacy(getPrivacy()));
    return () => { unsubscribe(); };
  }, []);

  const togglePrivacy = useCallback(() => {
    const next = !globalPrivacy;
    setStoredPrivacy(next);
    setGlobalPrivacy(next);
  }, []);

  return (
    <PrivacyContext.Provider value={{ privacy, togglePrivacy }}>
      {children}
    </PrivacyContext.Provider>
  );
}

export function usePrivacy() {
  const ctx = useContext(PrivacyContext);
  if (!ctx) throw new Error("usePrivacy deve ser usado dentro de PrivacyProvider");
  return ctx;
}
