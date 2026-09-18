import { useState } from "react";
import { ChevronDown, Plus, Trash2 } from "lucide-react";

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

              const seriesCount = cardEntrySeriesCount(e, state.cardEntries);
              return (
                <li key={e.id}>
                  <div className="flex items-center justify-between gap-3 py-1.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => (seriesCount > 1 ? setConfirming(e) : remove(e, "one"))}
                        aria-label={`Excluir ${e.description}`}
                        className="press grid h-6 w-6 shrink-0 place-items-center rounded-full text-muted-foreground/40 transition-colors hover:bg-muted/40 hover:text-expense"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                      <div className="min-w-0">
                        <div className="truncate text-[13px] text-foreground">{e.description}</div>
                        {card && (
                          <div className="truncate text-[10px] tracking-wide text-foreground">
                            {card.name}
                          </div>
                        )}
                      </div>
                    </div>
                    <span className="grid w-[calc(33.333%-5.33px)] shrink-0 place-items-center text-center text-[13px] tabular-nums text-foreground">
                      {brl(e.amount)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <AlertDialog open={confirming !== null} onOpenChange={(o) => { if (!o) setConfirming(null); }}>
        <AlertDialogContent className="max-w-sm rounded-3xl">

          <AlertDialogHeader>
            <AlertDialogTitle>Excluir item</AlertDialogTitle>
            <AlertDialogDescription>
              Aplicar também nos itens com o mesmo nome nas próximas faturas?
            </AlertDialogDescription>
          </AlertDialogHeader>
          {confirming && (
            <div className="grid gap-2">
              <Button variant="outline" className="h-11 rounded-2xl justify-start" onClick={() => remove(confirming, "one")}>Só este</Button>
              <Button variant="outline" className="h-11 rounded-2xl justify-start" onClick={() => remove(confirming, "future")}>Este e próximos</Button>
              <Button variant="destructive" className="h-11 rounded-2xl justify-start" onClick={() => remove(confirming, "all")}>Todos da série</Button>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-2xl">Cancelar</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
