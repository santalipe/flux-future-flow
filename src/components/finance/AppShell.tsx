import type { ReactNode } from "react";
import { Link, useRouterState, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useAutoTheme } from "@/lib/use-auto-theme";
import { Home, Lock, Moon, Sun, SunMoon } from "lucide-react";
import { lockSite } from "@/lib/gate.functions";

export function AppShell({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const { mode, isDark, cycle } = useAutoTheme();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isHome = pathname === "/";
  const router = useRouter();
  const lock = useServerFn(lockSite);
  async function handleLock() {
    await lock({});
    await router.navigate({ to: "/unlock", replace: true });
  }
  return (
    <div className="min-h-dvh bg-background">
      <div className="mx-auto max-w-md">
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
          className="press fixed bottom-[max(env(safe-area-inset-bottom),20px)] right-5 z-40 grid h-14 w-14 place-items-center rounded-full border bg-card/90 text-foreground shadow-card backdrop-blur"
        >
          <Home className="h-5 w-5" strokeWidth={2.2} />
        </Link>
      )}
    </div>
  );
}