import { useState } from "react";
import { ChevronDown, Plus, Trash2 } from "lucide-react";
import { useFinance } from "@/lib/finance/store";
import { monthLabelRel } from "@/lib/finance/calc";
import { useBrl } from "@/lib/finance/money";
import { cardCategories, cardEntrySeries, cardEntrySeriesCount, cardMonthOptions } from "@/lib/finance/cards";
import { removeCardEntriesWithUndo } from "@/lib/finance/undo";
import { SwipeRow } from "@/components/finance/SwipeRow";
import { CardActionSheet } from "@/components/finance/CardActionSheet";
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
  const [adding, setAdding] = useState(false);
  const [confirming, setConfirming] = useState<CardEntry | null>(null);

  const cards = cardCategories(state);
  const cardOrder = new Map(cards.map((c, i) => [c.id, i]));
  const cardById = new Map(cards.map((c) => [c.id, c]));

  const items = state.cardEntries
    .filter((e) => e.month === month && e.status === "previsto")
    .sort((a, b) =>
      (cardOrder.get(a.cardId) ?? 999) - (cardOrder.get(b.cardId) ?? 999)
      || b.amount - a.amount);
  const total = items.reduce((s, e) => s + e.amount, 0);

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
          <ul className="space-y-1">
            <li>
              <button
                type="button"
                onClick={() => setAdding(true)}
                className="press flex w-full items-center gap-3 rounded-2xl border border-dashed px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/30"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                  <Plus className="h-4 w-4" />
                </span>
                Adicionar item previsto
              </button>
            </li>
            {items.map((e) => {
              const card = cardById.get(e.cardId);
              const seriesCount = cardEntrySeriesCount(e, state.cardEntries);
              return (
                <li key={e.id}>
                  <SwipeRow
                    actions={
                      <button
                        type="button"
                        onClick={() => (seriesCount > 1 ? setConfirming(e) : remove(e, "one"))}
                        aria-label="Excluir"
                        className="grid h-9 w-9 place-items-center rounded-full bg-expense-soft"
                      >
                        <Trash2 className="h-4 w-4 text-expense" />
                      </button>
                    }
                  >
                    <div className="flex items-center justify-between gap-3 py-2">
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
                    </div>
                  </SwipeRow>
                </li>
              );
            })}
          </ul>
          {items.length > 0 && (
            <div className="mt-4 flex items-center justify-between border-t pt-3 text-xs font-semibold">
              <span className="text-muted-foreground">Total previsto</span>
              <span className="tabular-nums">{brl(total)}</span>
            </div>
          )}
        </div>
      )}

      <CardActionSheet
        action={adding ? "previsto" : null}
        month={month}
        onClose={() => setAdding(false)}
      />

      <AlertDialog open={confirming !== null} onOpenChange={(o) => { if (!o) setConfirming(null); }}>
        <AlertDialogContent className="max-w-sm rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir item previsto</AlertDialogTitle>
          </AlertDialogHeader>
          <p className="text-sm text-muted-foreground">
            Este item se repete em outras faturas. O que deseja excluir?
          </p>
          {confirming && (
            <div className="mt-2 grid gap-2">
              <button
                type="button"
                onClick={() => remove(confirming, "one")}
                className="press rounded-2xl border px-4 py-3 text-sm font-medium"
              >
                Só este
              </button>
              <button
                type="button"
                onClick={() => remove(confirming, "future")}
                className="press rounded-2xl border px-4 py-3 text-sm font-medium"
              >
                Este e próximos
              </button>
              <button
                type="button"
                onClick={() => remove(confirming, "all")}
                className="press rounded-2xl bg-expense px-4 py-3 text-sm font-semibold text-expense-foreground"
              >
                Todos da série
              </button>
            </div>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
