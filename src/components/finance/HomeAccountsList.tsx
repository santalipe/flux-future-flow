import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useFinance } from "@/lib/finance/store";
import { accountBalances } from "@/lib/finance/calc";
import { useBrl } from "@/lib/finance/money";
import { displayColor, useIsDark } from "@/lib/finance/display-color";
import { BalanceProjectionChart, type ProjectionPoint } from "@/components/finance/BalanceProjectionChart";

const palette = ["#8a05be", "#ec7000", "#5b6cff", "#22c55e", "#f97316", "#0ea5e9", "#ef4444", "#8a8f98"];

/** Contas do card de saldo: linhas padronizadas; o círculo troca a cor. */
export function HomeAccountsList() {
  const state = useFinance();
  const brl = useBrl();
  const isDark = useIsDark();
  const [picking, setPicking] = useState<string | null>(null);
  const rows = accountBalances(state);

  return (
    <ul className="-mx-3">
      {rows.map(({ account, balance }) => (
        <li key={account.id} className="flex h-10 items-center gap-2.5 px-3">
          <button
            type="button"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setPicking(picking === account.id ? null : account.id); }}
            aria-label={`Trocar cor de ${account.name}`}
            className="press h-4 w-4 shrink-0 rounded-full ring-1 ring-foreground/10"
            style={{ background: displayColor(account.color, isDark) }}
          />
          {picking === account.id ? (
            <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-2 overflow-x-auto">
              {palette.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={c}
                  onClick={(e) => {
                    e.preventDefault(); e.stopPropagation();
                    state.updateAccount(account.id, { color: c });
                    setPicking(null);
                  }}
                  className={`press h-6 w-6 shrink-0 rounded-full ${account.color === c ? "ring-2 ring-foreground ring-offset-1 ring-offset-card" : ""}`}
                  style={{ background: displayColor(c, isDark) }}
                />
              ))}
            </div>
          ) : (
            <>
              <span className="min-w-0 flex-1 truncate text-sm">{account.name}</span>
              <span className="shrink-0 text-sm font-semibold tabular-nums">{brl(balance)}</span>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Gráfico da projeção sempre na horizontal, em tela cheia. */
export function ChartFullscreen({ data, goal, onClose }: { data: ProjectionPoint[]; goal: number; onClose: () => void }) {
  const [portrait, setPortrait] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(orientation: portrait)");
    const apply = () => setPortrait(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void>; unlock?: () => void };
    document.documentElement.requestFullscreen?.().then(() => o.lock?.("landscape")).catch(() => {});
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      mq.removeEventListener("change", apply);
      document.body.style.overflow = prev;
      try { o.unlock?.(); } catch { /* noop */ }
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    };
  }, []);

  const box = portrait
    ? { width: "100dvh", height: "100dvw", transform: "translate(-50%, -50%) rotate(90deg)", left: "50%", top: "50%" }
    : { width: "100dvw", height: "100dvh", transform: "translate(-50%, -50%)", left: "50%", top: "50%" };

  return createPortal(
    <div className="fixed inset-0 z-[100] bg-background">
      <div className="absolute flex flex-col p-4" style={box}>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar gráfico"
          className="press absolute right-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-full bg-muted"
        >
          <X className="h-4 w-4" />
        </button>
        <div className="flex min-h-0 flex-1 items-center">
          <div className="w-full">
            <BalanceProjectionChart data={data} goal={goal} />
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
