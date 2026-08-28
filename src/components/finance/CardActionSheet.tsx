import { useEffect, useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { CardEntryForm } from "@/components/finance/CardEntryForm";
import { MANUAL_USED_LABEL } from "@/components/finance/CardProgressCard";
import { useFinance } from "@/lib/finance/store";
import { centsToNumber, maskCents, monthNamesLong, numberToCents, onlyDigits } from "@/lib/finance/calc";
import { useBrl } from "@/lib/finance/money";
import { cardSummary } from "@/lib/finance/cards";
import { useKeyboardInset, scrollFieldIntoView } from "@/lib/use-keyboard-inset";

type FinanceState = ReturnType<typeof useFinance>;

/** Ajusta o total "já usado" de um cartão via lançamento manual. */
export function setCardUsedTotal(state: FinanceState, month: string, cardId: string, value: number) {
  const s = cardSummary(state, month, cardId);
  const used = s.entries.filter((e) => e.status === "usado");
  const manual = used.find((e) => e.description === MANUAL_USED_LABEL);
  const others = used.filter((e) => e.id !== manual?.id).reduce((acc, e) => acc + e.amount, 0);
  const delta = Math.max(0, value - others);
  if (manual) {
    if (delta <= 0) state.removeCardEntry(manual.id);
    else state.updateCardEntry(manual.id, { amount: delta });
  } else if (delta > 0) {
    state.addCardEntry({ cardId, month, description: MANUAL_USED_LABEL, amount: delta, status: "usado" });
  }
}

export function CardActionSheet({
  action,
  month,
  defaultCardId,
  onClose,
}: {
  action: "usado" | "previsto" | null;
  month: string;
  defaultCardId?: string;
  onClose: () => void;
}) {
  const state = useFinance();
  const brl = useBrl();
  const kb = useKeyboardInset();
  const cards = state.categories.filter((c) => c.isCard);
  const perCard = cards.map((c) => ({ card: c, s: cardSummary(state, month, c.id) }));

  return (
    <Sheet open={action !== null} onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent
        side="bottom"
        className="rounded-t-3xl max-h-[85dvh] overflow-y-auto"
        style={{ paddingBottom: kb > 0 ? kb + 16 : undefined }}
      >
        <SheetHeader>
          <SheetTitle>
            {action === "usado" ? "Total já usado" : "Nova despesa prevista"}
          </SheetTitle>
        </SheetHeader>

        {action === "usado" ? (
          <div className="mt-2 space-y-2">
            <p className="text-xs text-muted-foreground">
              Ajuste quanto já foi usado da fatura de{" "}
              {monthNamesLong[Number(month.slice(5, 7)) - 1]?.toLowerCase()}.
            </p>
            {perCard.map(({ card, s }, i) => (
              <UsedRow
                key={card.id}
                name={card.name.replace("Cartão ", "")}
                color={card.color}
                value={s.used}
                planned={s.planned}
                autoFocus={i === 0}
                onSave={(v) => setCardUsedTotal(state, month, card.id, v)}
              />
            ))}
          </div>
        ) : action === "previsto" ? (
          <div className="mt-2">
            <CardEntryForm
              cards={cards}
              defaultCardId={defaultCardId ?? (cards[0]?.id ?? "")}
              month={month}
              defaultStatus="previsto"
              onAdd={(entries) => entries.forEach(state.addCardEntry)}
              onDone={onClose}
            />
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function UsedRow({
  name, color, value, planned, autoFocus, onSave,
}: {
  name: string;
  color?: string;
  value: number;
  planned: number;
  autoFocus?: boolean;
  onSave: (v: number) => void;
}) {
  const brl = useBrl();
  const [digits, setDigits] = useState(() => (value > 0 ? numberToCents(value) : ""));
  useEffect(() => { setDigits(value > 0 ? numberToCents(value) : ""); }, [value]);
  return (
    <div className="flex items-center gap-3 rounded-2xl border bg-card px-3 py-2.5">
      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{name}</div>
        <div className="text-[11px] text-muted-foreground">fatura {brl(planned)}</div>
      </div>
      <input
        inputMode="numeric"
        ref={(el) => {
          if (el && autoFocus && !el.dataset.focused) {
            el.dataset.focused = "1";
            window.setTimeout(() => el.focus({ preventScroll: true }), 350);
          }
        }}
        onFocus={(e) => { setDigits(""); scrollFieldIntoView(e.currentTarget); }}
        value={digits ? maskCents(digits) : ""}
        placeholder="R$ 0,00"
        onChange={(e) => setDigits(onlyDigits(e.target.value))}
        onBlur={() => onSave(centsToNumber(digits))}
        className="w-32 shrink-0 rounded-xl border bg-background px-2 py-1.5 text-right text-sm tabular-nums outline-none focus:ring-2 focus:ring-ring"
      />
    </div>
  );
}
