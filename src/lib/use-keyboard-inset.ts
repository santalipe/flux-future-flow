import { useEffect, useState } from "react";

/**
 * Altura ocupada pelo teclado virtual (iOS/Android) via visualViewport.
 * Retorna 0 em desktop ou quando o teclado está fechado.
 */
export function useKeyboardInset() {
  const [inset, setInset] = useState(0);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;

    const update = () => {
      const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      // ignora diferenças pequenas (barra de URL etc.)
      setInset(kb > 80 ? kb : 0);
    };

    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);

  return inset;
}

/** Garante que o campo focado fique visível acima do teclado. */
export function scrollFieldIntoView(el: HTMLElement | null) {
  if (!el) return;
  // Repete após a animação do teclado, quando a janela já subiu.
  for (const ms of [250, 550]) {
    window.setTimeout(() => {
      if (document.activeElement === el) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }, ms);
  }
}
