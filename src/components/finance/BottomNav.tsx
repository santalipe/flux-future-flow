import { Link, useRouterState } from "@tanstack/react-router";
import { Home, CreditCard, Wallet, FlaskConical, Layers } from "lucide-react";

const tabs = [
  { to: "/", label: "Início", icon: Home },
  { to: "/faturas", label: "Faturas", icon: CreditCard },
  { to: "/lancamentos", label: "Lançar", icon: Wallet },
  { to: "/simulacoes", label: "Simular", icon: FlaskConical },
  { to: "/contas", label: "Contas", icon: Layers },
] as const;

export function BottomNav() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 pb-[max(env(safe-area-inset-bottom),0px)]">
      <div className="mx-auto max-w-md px-3 pb-3">
        <div className={`rounded-3xl bg-card/90 backdrop-blur border shadow-card grid grid-cols-${tabs.length}`}>
          {tabs.map(({ to, label, icon: Icon }) => {
            const active = to === "/" ? path === "/" : path.startsWith(to);
            return (
              <Link
                key={to}
                to={to}
                className={`flex flex-col items-center gap-1 py-3 text-[11px] font-medium transition-colors ${
                  active ? "text-foreground" : "text-muted-foreground"
                }`}
              >
                <span
                  className={`grid place-items-center h-9 w-9 rounded-2xl transition-all ${
                    active ? "bg-foreground text-background" : ""
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" strokeWidth={2} />
                </span>
                {label}
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}