import { useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { CardCategorySelect } from "@/components/finance/CardCategorySelect";
import { CardEntryEditSheet } from "@/components/finance/CardEntryEditSheet";
import { CompactNumberInput } from "@/components/finance/CompactNumberInput";
import { MANUAL_USED_LABEL } from "@/components/finance/CardProgressCard";
import { useFinance } from "@/lib/finance/store";
import { centsToNumber, maskCents, monthNamesLong, onlyDigits } from "@/lib/finance/calc";
import { useBrl } from "@/lib/finance/money";
import { addMonthsKey, cardCategories, cardEntrySeries, cardMonthOptions } from "@/lib/finance/cards";
import { removeCardEntriesWithUndo } from "@/lib/finance/undo";
import type { CardEntry } from "@/lib/finance/types";
import { LongPressText } from "@/components/finance/LongPressText";
import { isCardBudget } from "@/lib/finance/card-planning";

const groupId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `budget-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Orçamentos compartilhados por categoria de cartão: gastos de qualquer cartão consomem o mesmo orçamento. */
export function CardBudgetsSheet({
  open,
  month,
  onClose,
}: {
  open: boolean;
  month: string;
  onClose: () => void;
}) {
  const state = useFinance();
  const brl = useBrl();
  const cards = useMemo(() => cardCategories(state), [state]);
  const primaryCard = cards[0];
  const monthOptions = useMemo(() => cardMonthOptions(), []);
  const [selectedMonth, setSelectedMonth] = useState(month);
  const [categoryId, setCategoryId] = useState("");
  const [digits, setDigits] = useState("");
  const [repeat, setRepeat] = useState(false);
  const [count, setCount] = useState("2");
  const [editing, setEditing] = useState<CardEntry | null>(null);

  useEffect(() => {
    if (open) setSelectedMonth(month);
  }, [open, month]);

  const activeCardIds = useMemo(() => new Set(cards.map((c) => c.id)), [cards]);
  const monthEntries = useMemo(
    () => state.cardEntries.filter((e) => e.month === selectedMonth && activeCardIds.has(e.cardId)),
    [state.cardEntries, selectedMonth, activeCardIds],
  );
  const budgets = useMemo(
    () => monthEntries.filter((e) => isCardBudget(e, state.categories)).sort((a, b) => b.amount - a.amount),
    [monthEntries, state.categories],
  );
  const usedByCat = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of monthEntries) {
      if (e.status !== "usado" || e.description === MANUAL_USED_LABEL || !e.categoryId) continue;
      map.set(e.categoryId, (map.get(e.categoryId) ?? 0) + e.amount);
    }
    return map;
  }, [monthEntries]);

  const amount = centsToNumber(digits);
  const selectedIndex = Math.max(0, monthOptions.findIndex((m) => m.key === selectedMonth));
  const maxCount = Math.max(1, monthOptions.length - selectedIndex);
  const times = repeat ? Math.max(1, Math.min(maxCount, Number(count) || 1)) : 1;

  const submit = () => {
    if (!primaryCard || !categoryId || amount <= 0) return;
    const cat = state.categories.find((c) => c.id === categoryId);
    const description = cat?.name ?? "Orçamento";
    const series = times > 1 ? groupId() : undefined;
    for (let i = 0; i < times; i++) {
      state.addCardEntry({
        cardId: primaryCard.id,
        month: addMonthsKey(selectedMonth, i),
        categoryId,
        description,
        amount,
        status: "previsto",
        plannedKind: "budget",
        groupId: series,
      });
    }
    setDigits("");
    setCategoryId("");
    setRepeat(false);
    toast.success(times > 1 ? `Orçamento de ${description} criado em ${times} meses` : `Orçamento de ${description} criado`);
  };

  const expenseCategories = useMemo(
    () => state.categories.filter((c) => !c.isCard && (c.kind === "despesa" || c.kind === "both")),
    [state.categories],
  );

  return (
    <>
      <Sheet open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
        <SheetContent side="bottom" className="rounded-t-3xl max-h-[85dvh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Orçamentos do cartão</SheetTitle>
          </SheetHeader>
          <p className="mt-1 text-xs text-muted-foreground">
            Gastos de qualquer cartão consomem o orçamento da categoria; o restante é projetado no cartão{" "}
            {primaryCard?.name.replace("Cartão ", "") ?? "principal"}.
          </p>

          <div className="mt-3 space-y-3">
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              aria-label="Mês do orçamento"
              className="w-full min-w-0 rounded-2xl border bg-background px-3 py-2.5 text-sm capitalize outline-none"
            >
              {monthOptions.map((m) => (
                <option key={m.key} value={m.key} className="capitalize">
                  {monthNamesLong[m.month]?.toLowerCase()} {m.year}
                </option>
              ))}
            </select>

            <CardCategorySelect value={categoryId} onChange={setCategoryId} />

            <input
              inputMode="numeric"
              value={digits ? maskCents(digits) : ""}
              onFocus={() => setDigits("")}
              onChange={(e) => setDigits(onlyDigits(e.target.value))}
              placeholder="Valor do orçamento (R$ 0,00)"
              className="w-full rounded-2xl border bg-background px-4 py-2.5 text-sm tabular-nums outline-none focus:ring-2 focus:ring-ring"
            />

            <div className="flex gap-2">
              {([false, true] as const).map((r) => (
                <button
                  key={String(r)}
                  type="button"
                  onClick={() => setRepeat(r)}
                  className={`press flex-1 rounded-full border px-3 py-2 text-xs font-medium transition-colors ${
                    repeat === r ? "bg-foreground text-background border-transparent" : "bg-muted/40 text-muted-foreground"
                  }`}
                >
                  {r ? "repetir mensal" : "só este mês"}
                </button>
              ))}
            </div>

            {repeat && (
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-muted/40 p-3">
                <span className="text-xs text-muted-foreground">Repetir por (meses)</span>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setCount(String(Math.max(1, times - 1)))} className="press h-7 w-7 rounded-full border bg-background text-sm">−</button>
                  <CompactNumberInput
                    aria-label="Repetir orçamento por quantos meses"
                    value={count}
                    onChange={setCount}
                    min={1}
                    max={maxCount}
                  />
                  <button type="button" onClick={() => setCount(String(Math.min(maxCount, times + 1)))} className="press h-7 w-7 rounded-full border bg-background text-sm">+</button>
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={!primaryCard || !categoryId || amount <= 0}
              onClick={submit}
              className="press flex w-full items-center justify-center gap-1.5 rounded-full bg-foreground px-4 py-2.5 text-sm font-medium text-background disabled:opacity-40"
            >
              <Plus className="h-4 w-4" /> adicionar orçamento
            </button>
          </div>

          <div className="mt-5 border-t pt-4">
            <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
              <span>Orçamentos cadastrados ({budgets.length})</span>
              <span className="tabular-nums font-medium text-foreground">
                {brl(budgets.reduce((s, b) => s + b.amount, 0))}
              </span>
            </div>
            {budgets.length === 0 ? (
              <p className="py-2 text-xs text-muted-foreground">Nenhum orçamento definido neste mês.</p>
            ) : (
              <ul className="space-y-1.5">
                {budgets.map((b) => {
                  const cat = state.categories.find((c) => c.id === b.categoryId);
                  const used = b.categoryId ? (usedByCat.get(b.categoryId) ?? 0) : 0;
                  const rem = b.amount - used;
                  return (
                    <li key={b.id}>
                      <button
                        type="button"
                        onClick={() => setEditing(b)}
                        className="press flex w-full items-center gap-2.5 rounded-2xl border bg-card px-3 py-2 text-left"
                      >
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: cat?.color ?? "#94a3b8" }} />
                        <span className="min-w-0 flex-1">
                          <LongPressText text={cat?.name ?? "Sem categoria"} className="block w-full text-sm font-medium" />
                          <span className="block truncate text-[11px] tabular-nums text-muted-foreground">
                            {b.description !== cat?.name ? `${b.description} · ` : ""}
                            usado {brl(used)} · {rem >= 0 ? `resta ${brl(rem)}` : `estourou ${brl(Math.abs(rem))}`}
                          </span>
                        </span>
                        <span className="shrink-0 text-sm font-semibold tabular-nums">{brl(b.amount)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <CardEntryEditSheet
        entry={editing}
        entries={state.cardEntries}
        cards={cards}
        categories={expenseCategories}
        onUpdate={(entry, patch, scope) => state.updateCardEntryScope(entry.id, patch, scope)}
        onRemove={(entry, scope) => {
          const targets = cardEntrySeries(entry, state.cardEntries, scope);
          removeCardEntriesWithUndo(targets, state.removeCardEntries, state.restoreCardEntries);
        }}
        onClose={() => setEditing(null)}
      />
    </>
  );
}