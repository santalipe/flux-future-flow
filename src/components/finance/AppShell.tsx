import type { ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useAutoTheme } from "@/lib/use-auto-theme";
import { usePrivacy } from "@/lib/finance/privacy";
import { Eye, EyeOff, Lock, Moon, Sun, SunMoon } from "lucide-react";

import { QuickAddProvider, QuickAddTrigger } from "@/components/finance/QuickAddFab";
import { FloatingCalculator } from "@/components/finance/FloatingCalculator";
import { DataMenu } from "@/components/finance/DataMenu";

export function AppShell({
  title,
  subtitle,
  action,
  wide,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  wide?: boolean;
  children: ReactNode;
}) {
  const { mode, isDark, cycle } = useAutoTheme();
  const { privacy, togglePrivacy } = usePrivacy();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isHome = pathname === "/";
  // O desbloqueio vive só na memória da aba: recarregar já pede o PIN de novo.
  function handleLock() {
    window.location.reload();
  }
  // Nas páginas com dock de filtros, o botão "+" vive dentro do dock.
  const fabInDock = ["/cartoes", "/lancamentos", "/categorias"].includes(pathname);
  return (
    <QuickAddProvider>
    <div
      className="min-h-dvh bg-background"
      style={{
        paddingLeft: "max(env(safe-area-inset-left), 0px)",
        paddingRight: "max(env(safe-area-inset-right), 0px)",
      }}
    >
      {/* Em paisagem/desktop o conteúdo ancora à esquerda, deixando a lateral direita livre para a calculadora flutuante */}
      <div
        className={
          wide
            ? // Visão de tabela (paisagem): ocupa a tela inteira, sem espaço reservado à calculadora
              "w-full max-w-none pl-3 landscape:pl-[max(env(safe-area-inset-left),12px)] landscape:pr-3 lg:mx-auto lg:max-w-6xl lg:pl-8 lg:pr-8"
            : "mx-auto landscape:mx-0 landscape:pl-[max(env(safe-area-inset-left),20px)] landscape:pr-28 lg:mx-auto lg:ml-[12vw] lg:pl-8 lg:pr-24 max-w-md landscape:max-w-lg lg:max-w-xl"
        }
      >

        <header className="px-5 pt-[max(env(safe-area-inset-top),20px)] pb-2 flex items-end justify-between gap-3">
          <div className="min-w-0">
            {subtitle && (
              <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
                {subtitle}
              </div>
            )}
            <h1 className="text-[26px] leading-tight font-semibold tracking-tight truncate">
              {title}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={cycle}
              aria-label={mode === "auto" ? "Tema automático (18h–6h escuro)" : isDark ? "Tema escuro" : "Tema claro"}
              title={mode === "auto" ? "Automático · escuro das 18h às 6h" : isDark ? "Escuro fixo" : "Claro fixo"}
              className="press flex h-9 w-9 items-center justify-center rounded-full border bg-card text-muted-foreground hover:text-foreground"
            >
              {mode === "auto" ? (
                <SunMoon className="h-4 w-4" />
              ) : isDark ? (
                <Moon className="h-4 w-4" />
              ) : (
                <Sun className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={togglePrivacy}
              aria-label={privacy ? "Mostrar valores" : "Ocultar valores"}
              title={privacy ? "Mostrar valores" : "Ocultar valores"}
              className="press flex h-9 w-9 items-center justify-center rounded-full border bg-card text-muted-foreground hover:text-foreground"
            >
              {privacy ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            </button>
            <DataMenu />
            {isHome && (
              <button
                type="button"
                onClick={handleLock}
                aria-label="Bloquear o app"
                title="Bloquear (pedir PIN)"
                className="press flex h-9 w-9 items-center justify-center rounded-full border bg-card text-muted-foreground hover:text-foreground"
              >
                <Lock className="h-4 w-4" />
              </button>
            )}
            {action}
          </div>
        </header>
        <main key={pathname} className={`page-enter pt-2 space-y-4 ${wide ? "px-3 pb-24" : "px-4 pb-28"}`}>
          {children}
        </main>
      </div>
      {!fabInDock && <QuickAddTrigger />}
      {/* Na visão de tabela em paisagem a calculadora fica de fora */}
      {!wide && <FloatingCalculator />}
    </div>
    </QuickAddProvider>
  );
}