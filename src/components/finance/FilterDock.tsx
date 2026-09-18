import type { ReactNode } from "react";

/**
 * Barra(s) de filtros flutuante(s), fixa(s) na parte de baixo da tela.
 * Permanece visível durante a rolagem e acompanha a área segura do iOS.
 */
export function FilterDock({ children }: { children: ReactNode }) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center landscape:justify-start lg:justify-center"
      style={{ paddingBottom: "max(env(safe-area-inset-bottom), 10px)" }}
    >
      <div className="pointer-events-auto w-full max-w-md px-3 landscape:ml-[max(env(safe-area-inset-left),20px)] landscape:max-w-lg lg:ml-[12vw] lg:max-w-xl lg:px-8">
        <div className="rounded-3xl border bg-background/80 p-2 shadow-lg backdrop-blur-xl space-y-2">
          {children}
        </div>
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
