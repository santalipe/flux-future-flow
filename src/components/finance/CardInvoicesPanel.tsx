import { ChevronDown } from "lucide-react";
import { useFinance } from "@/lib/finance/store";
import { monthLabelRel } from "@/lib/finance/calc";
import { useBrl } from "@/lib/finance/money";
import { cardMonthOptions } from "@/lib/finance/cards";

/** Bloco colapsável com os itens previstos (não concluídos) do mês. */
export function CardInvoicesPanel({
  month,
  onMonthChange,
  baseYear,
  open,
  onToggle,
  minimal = false,
}: {
  month: string;
  onMonthChange: (key: string) => void;
  baseYear: number;
  open: boolean;
  onToggle: () => void;
  /** Sem botões de mês e sem texto — apenas a seta para expandir. */
  minimal?: boolean;
}) {
  const state = useFinance();
  const brl = useBrl();
  const monthOptions = cardMonthOptions();

  const items = state.transactions
    .filter((t) => !t.scenarioId && !t.done && t.date.slice(0, 7) === month)
    .sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount);

  const totalIn = items.filter((t) => t.type === "receita").reduce((s, t) => s + t.amount, 0);
  const totalOut = items.filter((t) => t.type === "despesa").reduce((s, t) => s + t.amount, 0);

  return (
    <div className="border-t">
      {minimal ? (
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-label="Itens previstos do mês"
          className="press flex w-full items-center justify-end px-5 py-2.5 text-muted-foreground hover:bg-muted/20"
        >
          <ChevronDown
            className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
          />
        </button>
      ) : (
        <div className="flex items-center gap-2 px-5 py-3">
          <div className="-my-2 flex min-w-0 flex-1 gap-2 overflow-x-auto px-1 py-2 no-scrollbar">
            {monthOptions.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => onMonthChange(m.key)}
                className={`press shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-medium capitalize transition-all ${
                  month === m.key
                    ? "bg-foreground text-background border-transparent"
                    : "bg-muted/50 text-muted-foreground"
                }`}
              >
                {monthLabelRel(m.rel, baseYear)}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            aria-label="Itens previstos do mês"
            className="press shrink-0 rounded-full p-1 text-muted-foreground hover:bg-muted/40"
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
            />
          </button>
        </div>
      )}

      {open && (
        <div className="px-5 pb-5">
          {items.length === 0 ? (
            <p className="py-3 text-center text-xs text-muted-foreground">
              Nenhum item previsto neste mês.
            </p>
          ) : (
            <>
              <ul className="space-y-3">
                {items.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted/60 text-[11px] font-semibold tabular-nums text-muted-foreground">
                        {Number(t.date.slice(8, 10))}
                      </span>
                      <div className="min-w-0 truncate text-sm font-medium">{t.description}</div>
                    </div>
                    <span
                      className={`shrink-0 text-sm font-semibold tabular-nums ${
                        t.type === "receita" ? "text-income" : "text-expense"
                      }`}
                    >
                      {t.type === "receita" ? "+" : "−"} {brl(t.amount)}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex items-center justify-between border-t pt-3 text-xs font-semibold">
                <span className="text-muted-foreground">Saldo previsto</span>
                <span className={`tabular-nums ${totalIn - totalOut < 0 ? "text-expense" : "text-income"}`}>
                  {brl(totalIn - totalOut)}
                </span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
