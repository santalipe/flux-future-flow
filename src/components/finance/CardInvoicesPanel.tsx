import { useState } from "react";
import { Check, ChevronDown, Plus } from "lucide-react";

import { useFinance } from "@/lib/finance/store";
import { monthLabelRel } from "@/lib/finance/calc";
import { useBrl } from "@/lib/finance/money";
import { cardCategories, cardEntrySeries, cardEntrySeriesCount, cardMonthOptions } from "@/lib/finance/cards";
import { removeCardEntriesWithUndo } from "@/lib/finance/undo";
import { CardEntryForm } from "@/components/finance/CardEntryForm";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import { Button } from "@/components/ui/button";
import type { CardEntry } from "@/lib/finance/types";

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
  const [confirming, setConfirming] = useState<CardEntry | null>(null);
  const [adding, setAdding] = useState(false);

  const cards = cardCategories(state);
  const cardOrder = new Map(cards.map((c, i) => [c.id, i]));

  const cardById = new Map(cards.map((c) => [c.id, c]));

  const items = state.cardEntries
    .filter((e) => e.month === month && e.status === "previsto")
    .sort((a, b) =>
      (cardOrder.get(a.cardId) ?? 999) - (cardOrder.get(b.cardId) ?? 999)
      || b.amount - a.amount);

  const remove = (entry: CardEntry, scope: "one" | "future" | "all") => {
    const targets = cardEntrySeries(entry, state.cardEntries, scope);
    removeCardEntriesWithUndo(targets, state.removeCardEntries, state.restoreCardEntries);
    setConfirming(null);
  };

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
          {adding ? (
            <div className="pb-3">
              <CardEntryForm
                cards={cards}
                defaultCardId={cards[0]?.id ?? ""}
                month={month}
                defaultStatus="previsto"
                onAdd={(entries) => entries.forEach((e) => state.addCardEntry(e))}
                onDone={() => setAdding(false)}
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="press mb-1 flex items-center gap-1.5 py-1 text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <Plus className="h-3.5 w-3.5" />
              Adicionar item previsto
            </button>
          )}
          <ul className="space-y-0.5">
            {items.map((e) => {
              const card = cardById.get(e.cardId);
              const previsto = e.status === "previsto";
              return (
                <li key={e.id}>
                  <div className="flex items-center justify-between gap-3 py-1.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => remove(e, "one")}
                        aria-label={`Excluir ${e.description}`}
                        className={`press grid h-6 w-6 shrink-0 place-items-center rounded-full text-muted-foreground/40 transition-colors hover:bg-muted/40 ${
                          previsto ? "hover:text-expense" : "hover:text-income"
                        }`}
                      >
                        {previsto ? <Trash2 className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditing(e)}
                        className="min-w-0 text-left"
                      >
                        <div className="truncate text-[13px] text-foreground">{e.description}</div>
                        {card && (
                          <div className="truncate text-[10px] tracking-wide text-foreground">
                            {card.name}
                          </div>
                        )}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditing(e)}
                      className="grid w-[calc(33.333%-5.33px)] shrink-0 place-items-center text-center text-[13px] tabular-nums text-foreground"
                    >
                      {brl(e.amount)}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <CardEntryEditSheet
        entry={editing}
        entries={state.cardEntries}
        cards={cards}
        categories={state.categories.filter((c) => !c.isCard && (c.kind === "despesa" || c.kind === "both"))}
        onUpdate={(entry, patch, scope) => state.updateCardEntryScope(entry.id, patch, scope)}
        onRemove={(entry, scope) => remove(entry, scope)}
        onClose={() => setEditing(null)}
      />
    </div>
  );
}

