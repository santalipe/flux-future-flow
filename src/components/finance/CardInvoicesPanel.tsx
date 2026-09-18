import { ChevronDown } from "lucide-react";
import { useFinance } from "@/lib/finance/store";
import { monthLabelRel } from "@/lib/finance/calc";
import { useBrl } from "@/lib/finance/money";
import { cardCategories, cardMonthOptions } from "@/lib/finance/cards";

/** Bloco colapsável com os itens previstos dos cartões no mês. */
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

  const cards = cardCategories(state);
  const cardOrder = new Map(cards.map((c, i) => [c.id, i]));
  const cardById = new Map(cards.map((c) => [c.id, c]));

  const items = state.cardEntries
    .filter((e) => e.month === month && e.status === "previsto")
    .sort((a, b) =>
      (cardOrder.get(a.cardId) ?? 999) - (cardOrder.get(b.cardId) ?? 999)
      || b.amount - a.amount);
  const total = items.reduce((s, e) => s + e.amount, 0);

  return (
    <div className="border-t">
      {minimal ? (
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-label="Itens previstos dos cartões"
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
            aria-label="Itens previstos dos cartões"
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
              Nenhum item previsto nos cartões neste mês.
            </p>
          ) : (
            <>
              <ul className="space-y-3">
                {items.map((e) => {
                  const card = cardById.get(e.cardId);
                  return (
                    <li key={e.id} className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="h-8 w-8 shrink-0 rounded-full"
                          style={{ background: card?.color ?? "var(--muted)" }}
                        />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium">{e.description}</div>
                          {card && (
                            <div className="truncate text-[10px] uppercase tracking-wider text-muted-foreground">
                              {card.name}
                            </div>
                          )}
                        </div>
                      </div>
                      <span className="shrink-0 text-sm font-semibold tabular-nums">
                        {brl(e.amount)}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-4 flex items-center justify-between border-t pt-3 text-xs font-semibold">
                <span className="text-muted-foreground">Total previsto</span>
                <span className="tabular-nums">{brl(total)}</span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
