import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Barra(s) de filtros flutuante(s), fixa(s) na parte de baixo da tela.
 * Permanece visível durante a rolagem, acima do botão de lançar, e
 * respeita a área segura do iOS. Reserva no fluxo da página um espaço
 * com a mesma altura do menu (medida dinamicamente), para não cobrir
 * o último conteúdo.
 */
export function FilterDock({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setHeight(el.offsetHeight);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  return (
    <>
      {/* Espaço reservado no fluxo, com a mesma altura do menu flutuante. */}
      <div aria-hidden style={{ height: height + 8 }} />
      {createPortal(
        <div
          ref={ref}
          className="pointer-events-none fixed inset-x-0 z-40"
          style={{ bottom: "max(env(safe-area-inset-bottom), 20px)" }}
        >
          {/* Mesma grade do conteúdo principal, alinhada na mesma linha do botão "+":
              a borda direita para antes do FAB (20px + 56px do botão + 12px de respiro). */}
          <div className="mx-auto w-full max-w-md pl-4 pr-[88px] landscape:mx-0 landscape:max-w-lg landscape:pl-[max(env(safe-area-inset-left),20px)] landscape:pr-28 lg:mx-auto lg:ml-[12vw] lg:max-w-xl lg:pl-8 lg:pr-24">
            <div className="pointer-events-auto rounded-3xl border bg-background/80 p-2 shadow-lg backdrop-blur-xl">
              <div className="space-y-2">{children}</div>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}


/** Uma linha rolável de botões dentro do dock. */
export function FilterDockRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-2 overflow-x-auto no-scrollbar px-1 py-0.5">{children}</div>
  );
}
