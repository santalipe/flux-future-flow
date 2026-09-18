import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "@tanstack/react-router";
import { Home } from "lucide-react";

/**
 * Barra(s) de filtros flutuante(s), fixa(s) na parte de baixo da tela.
 * Permanece visível durante a rolagem. O botão "+" agora vive DENTRO do dock
 * (primeiro item da primeira linha), então não há mais espaço reservado à
 * direita. Reserva no fluxo da página um espaço com a mesma altura do menu
 * (medida dinamicamente), para não cobrir o último conteúdo.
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
          style={{ bottom: "max(env(safe-area-inset-bottom), 12px)" }}
        >
          {/* Mesma grade do conteúdo principal. */}
          <div className="mx-auto w-full max-w-md px-3 landscape:mx-0 landscape:max-w-lg landscape:pl-[max(env(safe-area-inset-left),20px)] landscape:pr-4 lg:mx-auto lg:ml-[12vw] lg:max-w-xl lg:px-8">
            <div className="pointer-events-auto overflow-hidden rounded-[22px] border border-border/70 bg-card/95 p-2 shadow-card backdrop-blur-2xl supports-[backdrop-filter]:bg-card/85">
              <div className="space-y-2">{children}</div>
              <HomeDockButton />
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

/** Botão Home da dock: alinhado com o "+" da linha de meses, mesma cor. */
function HomeDockButton() {
  const navigate = useNavigate();
  return (
    <div className="flex items-center px-0.5 pt-2">
      <button
        type="button"
        aria-label="Ir para a tela inicial"
        title="Tela inicial"
        onClick={() => navigate({ to: "/" })}
        className="press grid h-10 w-10 shrink-0 place-items-center rounded-full border border-home-accent bg-home-accent text-home-accent-foreground ring-4 ring-card transition-transform active:scale-95"
      >
        <Home className="h-[18px] w-[18px]" strokeWidth={2.4} />
      </button>
    </div>
  );
}

/** Uma linha rolável de botões dentro do dock. */
export function FilterDockRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex snap-x snap-mandatory items-center gap-2 overflow-x-auto no-scrollbar px-0.5 py-0.5 [scroll-padding-inline:2px] [&>*]:snap-start">
      {children}
    </div>
  );
}
