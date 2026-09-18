import type { ReactNode } from "react";

/**
 * Barra(s) de filtros flutuante(s), fixa(s) na parte de baixo da tela.
 * Permanece visível durante a rolagem, acima do botão de lançar, e
 * respeita a área segura do iOS. Também reserva espaço no fluxo da
 * página para não cobrir o último conteúdo.
 */
export function FilterDock({ children }: { children: ReactNode }) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-5"
      style={{ paddingBottom: "calc(max(env(safe-area-inset-bottom), 20px) + 72px)" }}
    >
      <div className="pointer-events-auto rounded-3xl border bg-background/80 p-2 shadow-lg backdrop-blur-xl">
        <div className="space-y-2">{children}</div>
      </div>
    </div>
  );
}


/** Uma linha rolável de botões dentro do dock. */
export function FilterDockRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-2 overflow-x-auto no-scrollbar px-1 py-0.5">{children}</div>
  );
}
