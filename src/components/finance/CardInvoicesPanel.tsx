import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { useFinance } from "@/lib/finance/store";
import {
  centsToNumber, daysInMonth, isoDate, maskCents, monthLabelRel, numberToCents, onlyDigits,
} from "@/lib/finance/calc";
import { useBrl } from "@/lib/finance/money";
import { cardCategories, cardMonthOptions, cardSummary, plannedInvoice } from "@/lib/finance/cards";
import type { Category } from "@/lib/finance/types";

const DEFAULT_DUE_DAY = 10;

/** Bloco colapsável com o valor da fatura de cada cartão no mês, editável. */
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
  const cards = cardCategories(state);
  const monthOptions = cardMonthOptions();
  const rows = cards.map((card) => {
    const planned = plannedInvoice(state, card.id, month);
    const simulated = cardSummary(state, month, card.id).simulated;
    return { card, value: planned, available: planned - simulated };
  });

  /** Define o valor da fatura do cartão no mês (cria, atualiza ou remove o lançamento). */
  function setInvoice(card: Category, amount: number) {
    const items = state.transactions.filter((t) =>
      t.type === "despesa" && !t.scenarioId && t.categoryId === card.id
      && t.date.slice(0, 7) === month);
    const year = Number(month.slice(0, 4));
    const m = Number(month.slice(5, 7)) - 1;
    const date = isoDate(year, m, Math.min(card.dueDay ?? DEFAULT_DUE_DAY, daysInMonth(year, m)));
    if (amount <= 0) {
      if (items.length) state.removeTransactions(items.map((t) => t.id));
      return;
    }
    if (items[0]) {
      state.updateTransaction(items[0].id, { amount, date });
      if (items.length > 1) state.removeTransactions(items.slice(1).map((t) => t.id));
      return;
    }
    const key = card.name.toLowerCase().replace("cartão ", "");
    const accountId = state.accounts.find((a) => a.name.toLowerCase().includes(key))?.id
      ?? state.accounts[0]?.id;
    if (!accountId) return;
    state.addTransaction({
      type: "despesa",
      description: `Fatura ${card.name.replace("Cartão ", "")}`,
      amount,
      date,
      categoryId: card.id,
      accountId,
    });
  }

  return (
    <div className="border-t">
      {minimal ? (
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-label="Valor das faturas"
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
            aria-label="Valor das faturas"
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
          <ul className="space-y-3.5">
            {rows.map(({ card, value, available }) => (
              <InvoiceRow
                key={`${card.id}-${month}`}
                card={card}
                value={value}
                available={available}
                onSave={(v) => setInvoice(card, v)}
              />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function InvoiceRow({
  card, value, available, onSave,
}: {
  card: Category;
  value: number;
  available: number;
  onSave: (v: number) => void;
}) {
  const brl = useBrl();
  const [editing, setEditing] = useState(false);
  const [digits, setDigits] = useState("");

  const start = () => { setDigits(""); setEditing(true); };
  const commit = () => { onSave(centsToNumber(digits)); setEditing(false); };

  return (
    <li className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="h-8 w-8 shrink-0 rounded-full" style={{ background: card.color }} />
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">{card.name}</div>
          <div
            className={`text-[10px] uppercase tracking-wider ${
              available < 0 ? "text-expense" : "text-muted-foreground"
            }`}
          >
            disponível {brl(available)}
          </div>
        </div>
      </div>
      {editing ? (
        <input
          autoFocus
          inputMode="numeric"
          value={digits ? `R$ ${maskCents(digits)}` : ""}
          placeholder="R$ 0,00"
          onFocus={() => setDigits("")}
          onChange={(e) => setDigits(onlyDigits(e.target.value))}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") setEditing(false);
          }}
          className="w-32 shrink-0 rounded-lg border bg-background px-2 py-1.5 text-right text-sm font-semibold tabular-nums outline-none focus:ring-2 focus:ring-ring"
        />
      ) : (
        <button
          type="button"
          onClick={start}
          className="press shrink-0 text-sm font-semibold tabular-nums underline decoration-dotted decoration-muted-foreground/50 underline-offset-4"
        >
          {value > 0 ? brl(value) : "—"}
        </button>
      )}
    </li>
  );
}
