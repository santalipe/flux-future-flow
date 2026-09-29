import { useMemo } from "react";
import { ChevronRight } from "lucide-react";
import { useFinance } from "@/lib/finance/store";
import { monthNames, monthNamesLong } from "@/lib/finance/calc";
import { useBrlShort } from "@/lib/finance/money";
import { cardMonthOptions, cardSummary } from "@/lib/finance/cards";

/** Resumo mensal de todas as faturas: previsto, composição e quanto ainda cabe. */
export function InvoiceMonthsList({ month, onSelect }: { month: string; onSelect: (key: string) => void }) {
  const state = useFinance();
  const brlShort = useBrlShort();
  const months = useMemo(
    () => cardMonthOptions().map((m) => ({ ...m, summary: cardSummary(state, m.key, "all") })),
    [state],
  );
  const cols = "grid-cols-[48px_62px_minmax(56px,1fr)_66px]";
  return (
    <div className="px-3 pb-4">
      <div className={`grid ${cols} items-center gap-2 border-b border-border/60 px-2 pb-1.5 text-[9px] font-medium uppercase tracking-wide text-muted-foreground`}>
        <span>Mês</span><span className="text-right">Previsto</span><span /><span className="text-right">Cabe</span>
      </div>
      {months.map(({ key, month: mi, year, summary }) => {
        const base = Math.max(summary.planned, summary.simulated, 1);
        const usedW = Math.min(100, (summary.used / base) * 100);
        const fcW = Math.min(100 - usedW, (summary.forecast / base) * 100);
        const selected = key === month;
        return (
          <button
            key={key}
            type="button"
            onClick={() => onSelect(key)}
            aria-label={`Selecionar ${monthNamesLong[mi]} de ${year}`}
            className={`press grid w-full ${cols} items-center gap-2 rounded-xl border-b border-border/40 px-2 py-2.5 text-left last:border-0 hover:bg-muted/30 ${selected ? "bg-muted/50" : ""}`}
          >
            <span className="text-xs font-semibold tabular-nums">{monthNames[mi]}/{String(year).slice(2)}</span>
            <span className="text-right text-[11px] font-semibold tabular-nums">{brlShort(summary.planned)}</span>
            <span className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <span className="flex h-full">
                <span className="h-full bg-foreground/70" style={{ width: `${usedW}%` }} />
                <span className="h-full bg-foreground/30" style={{ width: `${fcW}%` }} />
              </span>
            </span>
            <span className={`flex items-center justify-end gap-0.5 text-[11px] font-semibold tabular-nums ${summary.remaining < 0 ? "text-expense" : "text-income"}`}>
              {brlShort(Math.abs(summary.remaining))}
              <ChevronRight className="h-3 w-3 opacity-60" />
            </span>
          </button>
        );
      })}
    </div>
  );
}
