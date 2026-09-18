import type { ReactNode } from "react";

/**
 * Barra(s) de filtros flutuante(s), fixa(s) na parte de baixo da tela.
 * Permanece visível durante a rolagem, acima do botão de lançar, e
 * respeita a área segura do iOS. Também reserva espaço no fluxo da
 * página para não cobrir o último conteúdo.
 */
export function FilterDock({ children }: { children: ReactNode }) {
  return (
    <>
      {/* espaço reservado no fim da página */}
      <div aria-hidden className="h-28" />
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center landscape:justify-start lg:justify-center"
        style={{ paddingBottom: "calc(max(env(safe-area-inset-bottom), 12px) + 64px)" }}
      >
        <div className="pointer-events-auto w-full max-w-md px-4 landscape:ml-[max(env(safe-area-inset-left),20px)] landscape:max-w-lg landscape:pr-28 lg:ml-[12vw] lg:max-w-xl lg:pl-12 lg:pr-24">
          <div className="space-y-2 rounded-3xl border bg-background/80 p-2 shadow-lg backdrop-blur-xl">
            {children}
          </div>
        </div>
      </div>
    </>
  );
}

/** Uma linha rolável de botões dentro do dock. */
export function FilterDockRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-2 overflow-x-auto no-scrollbar px-1 py-0.5">{children}</div>
  );
}
