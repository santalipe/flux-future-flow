import { useMemo } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ChevronDown, ChevronRight } from "lucide-react";

import { useFinance } from "@/lib/finance/store";
import { monthNamesLong } from "@/lib/finance/calc";
import { useBrlShort } from "@/lib/finance/money";
import { cardMonthOptions, cardSummary } from "@/lib/finance/cards";

/** Resumo mensal das faturas, com composição entre usado e ainda previsto. */
export function CardInvoicesPanel({
  month,
  onMonthChange,
  open,
  onToggle,
}: {
  month: string;
  onMonthChange: (key: string) => void;
  baseYear: number;
  open: boolean;
  onToggle: () => void;
  minimal?: boolean;
}) {
  const state = useFinance();
  const brlShort = useBrlShort();
  const navigate = useNavigate();
  const months = useMemo(
    () => cardMonthOptions().map((item) => ({ ...item, summary: cardSummary(state, item.key, "all") })),
    [state],
  );

  const openMonth = (key: string) => {
    onMonthChange(key);
    void navigate({ to: "/cartoes", search: { month: key } });
  };

  return (
    <div className="border-t border-hero-foreground/10">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="press flex w-full items-center justify-between px-5 py-3 text-left hover:bg-hero-foreground/5"
      >
        <div>
          <div className="text-[10px] font-medium uppercase tracking-wide text-hero-foreground/60">Visão mensal</div>
          <div className="text-xs font-medium text-hero-foreground/90">Todas as faturas</div>
        </div>
        <ChevronDown className={`h-4 w-4 text-hero-foreground/60 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="max-h-72 overflow-y-auto px-3 pb-4 no-scrollbar">
          <div className="grid grid-cols-[72px_66px_minmax(88px,1fr)_70px] items-end gap-2 border-b border-hero-foreground/10 px-2 pb-2 text-[9px] font-medium uppercase tracking-wide text-hero-foreground/45">
            <span>Mês</span>
            <span className="text-right">Previsto</span>
            <span>Usado + previsto</span>
            <span className="text-right">Ainda cabe</span>
          </div>

          {months.map(({ key, month: monthIndex, year, summary }) => {
            const base = Math.max(summary.planned, summary.simulated, 1);
            const usedWidth = Math.min(100, (summary.used / base) * 100);
            const forecastWidth = Math.min(100 - usedWidth, (summary.forecast / base) * 100);
            const remaining = summary.remaining;
            const selected = key === month;
            return (
              <button
                key={key}
                type="button"
                onClick={() => openMonth(key)}
                className={`press grid w-full grid-cols-[72px_66px_minmax(88px,1fr)_70px] items-center gap-2 border-b border-hero-foreground/10 px-2 py-3 text-left transition-colors last:border-0 hover:bg-hero-foreground/5 ${selected ? "bg-hero-foreground/5" : ""}`}
                aria-label={`Abrir faturas de ${monthNamesLong[monthIndex]} de ${year}`}
              >
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold capitalize text-hero-foreground">{monthNamesLong[monthIndex]}</span>
                  <span className="block text-[9px] tabular-nums text-hero-foreground/45">{year}</span>
                </span>
                <span className="text-right text-[11px] font-semibold tabular-nums text-hero-foreground">{brlShort(summary.planned)}</span>
                <span className="min-w-0">
                  <span className="flex h-2 w-full overflow-hidden rounded-full bg-hero-foreground/10">
                    <span className="h-full bg-income" style={{ width: `${usedWidth}%` }} />
                    <span className="h-full bg-info" style={{ width: `${forecastWidth}%` }} />
                  </span>
                  <span className="mt-1 flex justify-between gap-1 text-[9px] tabular-nums text-hero-foreground/50">
                    <span>{brlShort(summary.used)} usado</span>
                    <span>{brlShort(summary.forecast)} previsto</span>
                  </span>
                </span>
                <span className={`flex items-center justify-end gap-0.5 text-right text-[11px] font-semibold tabular-nums ${remaining < 0 ? "text-expense" : "text-income"}`}>
                  {brlShort(Math.abs(remaining))}
                  <ChevronRight className="h-3 w-3 shrink-0 opacity-60" />
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}