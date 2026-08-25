import { useEffect, useState } from "react";

/** true quando a tela está em paisagem (mais larga que alta). SSR-safe. */
export function useIsLandscape() {
  const [landscape, setLandscape] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(orientation: landscape)");
    const apply = () => setLandscape(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  return landscape;
}
