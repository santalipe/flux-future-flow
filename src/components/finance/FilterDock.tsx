import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "@tanstack/react-router";
import { Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dockHiddenAfterScroll, dockHiddenAfterGesture } from "@/lib/dock-scroll";

/**
 * Barra(s) de filtros fixa(s), preenchendo toda a parte inferior da tela
 * (full-bleed, cantos retos, com borda superior). Permanece visível durante
 * a rolagem. O botão "+" vive DENTRO do dock (primeiro item da primeira
 * linha). Reserva no fluxo da página um espaço com a mesma altura do menu
 * (medida dinamicamente), para não cobrir o último conteúdo.
 */
export function FilterDock({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    let anchor = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const delta = y - anchor;
      setHidden((current) => dockHiddenAfterScroll(current, delta, y));
      if (Math.abs(delta) >= 12 || y <= 8) anchor = y;
    };
    const onOrientation = () => {
      anchor = window.scrollY;
      setHidden(false);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.matchMedia("(orientation: landscape)").addEventListener("change", onOrientation);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.matchMedia("(orientation: landscape)").removeEventListener("change", onOrientation);
    };
  }, []);

  // Páginas mais curtas que a tela nunca rolam; ali o gesto (roda/toque)
  // controla a dock diretamente, no mesmo padrão de rolar para cima/baixo.
  useEffect(() => {
    const pageScrollable = () =>
      document.documentElement.scrollHeight > window.innerHeight + 8;
    let gestureDelta = 0;
    let lastTouchY: number | null = null;
    const apply = (delta: number) => {
      if (pageScrollable()) {
        gestureDelta = 0;
        return;
      }
      gestureDelta += delta;
      if (Math.abs(gestureDelta) >= 12) {
        const d = gestureDelta;
        gestureDelta = 0;
        setHidden((current) => dockHiddenAfterGesture(current, d));
      }
    };
    const onWheel = (e: WheelEvent) => apply(e.deltaY);
    const onTouchStart = (e: TouchEvent) => {
      lastTouchY = e.touches[0]?.clientY ?? null;
      gestureDelta = 0;
    };
    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY ?? null;
      if (lastTouchY !== null && y !== null) apply(lastTouchY - y);
      lastTouchY = y;
    };
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
    };
  }, []);

  // Toque/clique em espaço vazio (sem botão, link, campo ou ação) alterna a dock.
  useEffect(() => {
    const interactive =
      'a,button,input,select,textarea,label,summary,[role="button"],[role="link"],[role="menuitem"],[role="tab"],[role="switch"],[role="checkbox"],[role="option"],[role="dialog"],[contenteditable="true"],[tabindex]:not([tabindex="-1"]),[data-radix-popper-content-wrapper],.filter-dock,.swipe-row';
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return;
      const t = e.target as Element | null;
      if (!t || !(t instanceof Element) || t.closest(interactive)) return;
      if (window.getSelection()?.toString()) return;
      if (document.querySelector('[role="dialog"][data-state="open"]')) return;
      setHidden((h) => !h);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  useLayoutEffect(() => {
    setPortalTarget(document.body);
  }, []);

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
  }, [portalTarget]);

  return (
    <>
      {/* Espaço reservado no fluxo, com a mesma altura do menu flutuante. */}
      <div aria-hidden style={{ height: height + 8 }} />
      {portalTarget && createPortal(
        <div
          ref={ref}
          data-dock-hidden={hidden}
          aria-hidden={hidden}
          inert={hidden}
          className="filter-dock pointer-events-none fixed bottom-0 left-0 right-0 z-40 w-full border-t border-border bg-card"
          style={{
            paddingBottom: "max(env(safe-area-inset-bottom, 0px), 10px)",
          }}
        >
          {/* Mesma grade do conteúdo principal. */}
          <div className="mx-auto w-full max-w-md px-3 pt-2 landscape:mx-0 landscape:max-w-lg landscape:pl-[max(env(safe-area-inset-left),20px)] landscape:pr-4 lg:mx-auto lg:ml-[12vw] lg:max-w-xl lg:px-8">
            <div className="pointer-events-auto space-y-2">{children}</div>
          </div>
        </div>,
        portalTarget,
      )}
    </>
  );
}

/** Botão Home da dock: primeiro item da linha de meses, à esquerda do "+". */
export function HomeDockButton() {
  const navigate = useNavigate();
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label="Ir para a tela inicial"
      title="Tela inicial"
      onClick={() => navigate({ to: "/" })}
      className="press grid h-10 w-10 shrink-0 place-items-center rounded-full border border-home-accent bg-home-accent text-home-accent-foreground ring-4 ring-card transition-transform hover:bg-home-accent hover:text-home-accent-foreground active:scale-95"
    >
      <Home className="h-[18px] w-[18px]" strokeWidth={2.4} />
    </Button>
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

/**
 * Linha do dock com o botão Home fixo: ele fica FORA da área de rolagem,
 * então continua visível mesmo com o restante da linha rolado até o fim.
 */
export function HomeDockRow({
  children,
  fixedRight,
}: {
  children: ReactNode;
  /** Botão pequeno fixo à direita (fora da rolagem), ex.: alternar a 2ª linha. */
  fixedRight?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-2">
      <HomeDockButton />
      <div className="min-w-0 flex-1">
        <FilterDockRow>{children}</FilterDockRow>
      </div>
      {fixedRight}
    </div>
  );
}
