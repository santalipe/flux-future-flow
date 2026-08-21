import { useEffect, useState } from "react";

/**
 * Estado que memoriza a última seleção do usuário no navegador.
 * Na primeira renderização usa o fallback (SSR-safe) e, após hidratar,
 * aplica o valor salvo — se ele ainda for válido.
 */
export function usePersistedState<T>(
  key: string,
  fallback: T,
  isValid?: (value: T) => boolean,
) {
  const [value, setValue] = useState<T>(fallback);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw !== null) {
        const parsed = JSON.parse(raw) as T;
        if (!isValid || isValid(parsed)) setValue(parsed);
      }
    } catch {
      /* ignora storage indisponível */
    }
    setHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* ignora storage indisponível */
    }
  }, [key, value, hydrated]);

  return [value, setValue] as const;
}
