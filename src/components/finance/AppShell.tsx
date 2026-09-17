import type { ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useAutoTheme } from "@/lib/use-auto-theme";
import { usePrivacy } from "@/lib/finance/privacy";
import { Eye, EyeOff, Home as HomeIcon, Lock, Moon, Sun, SunMoon } from "lucide-react";

import { QuickAddFab } from "@/components/finance/QuickAddFab";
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
  return (
    <div
      className="min-h-dvh bg-background"
      style={{
        paddingLeft: "max(env(safe-area-inset-left), 0px)",
        paddingRight: "max(env(safe-area-inset-right), 0px)",
      }}
    >
      {/* Em paisagem/desktop o conteúdo ancora à esquerda, deixando a lateral direita livre para a calculadora flutuante */}
      <div
        className={`mx-auto landscape:mx-0 landscape:pl-[max(env(safe-area-inset-left),20px)] landscape:pr-28 lg:mx-auto lg:ml-[12vw] lg:pl-8 lg:pr-24 ${
          wide ? "max-w-5xl pl-3" : "max-w-md landscape:max-w-lg lg:max-w-xl"
        }`}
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
        <main key={pathname} className="page-enter px-4 pb-28 pt-2 space-y-4">
          {children}
        </main>
      </div>
      {!isHome && (
        <Link
          to="/"
          aria-label="Voltar para a tela inicial"
          title="Início"
          className="press fixed left-[max(env(safe-area-inset-left),34px)] bottom-[max(env(safe-area-inset-bottom),20px)] z-40 flex h-9 w-9 items-center justify-center rounded-full border border-home-accent bg-home-accent text-home-accent-foreground shadow-[0_4px_14px_oklch(0.55_0.23_263/0.45)] hover:bg-home-accent/90"
        >
          <HomeIcon className="h-4 w-4" />
        </Link>
      )}
      <QuickAddFab />
      <FloatingCalculator />
    </div>

  );
}