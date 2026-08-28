import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Check, Clock, Trash2 } from "lucide-react";
import { usePersistedState } from "@/lib/use-persisted-state";
import { AppShell } from "@/components/finance/AppShell";
import { CardProgressBar, CardProgressCard, MANUAL_USED_LABEL } from "@/components/finance/CardProgressCard";
import { CardEntryForm } from "@/components/finance/CardEntryForm";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useFinance } from "@/lib/finance/store";
import { brl, centsToNumber, maskCents, monthNamesLong, numberToCents, onlyDigits } from "@/lib/finance/calc";
import { cardCategories, cardMonthOptions, cardSummary, nextMonthKey, plannedInvoice } from "@/lib/finance/cards";
import type { CardEntry } from "@/lib/finance/types";

export const Route = createFileRoute("/cartoes")({
  validateSearch: (search: Record<string, unknown>): { action?: "usado" | "previsto" } => ({
    action: search.action === "usado" || search.action === "previsto"
      ? (search.action as "usado" | "previsto")
      : undefined,
  }),

  head: () => ({
    meta: [
      { title: "Simulação de cartões · Ora" },
      { name: "description", content: "Acompanhe quanto já foi usado da fatura de cada cartão e simule os gastos que ainda faltam no mês." },
      { property: "og:title", content: "Simulação de cartões · Ora" },
      { property: "og:description", content: "Quanto já foi usado da fatura e quanto ainda deve ser gasto, por cartão e por mês." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CartoesPage,
});

function CartoesPage() {
  const state = useFinance();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const { addCardEntry, updateCardEntry, removeCardEntry } = state;
  const cards = useMemo(() => cardCategories(state), [state]);
  const months = useMemo(() => cardMonthOptions(), []);
  const [month, setMonth] = usePersistedState<string>(
    "ora.cardMonth",
    (() => {
      const next = nextMonthKey();
      const opts = cardMonthOptions();
      return opts.some((m) => m.key === next) ? next : (opts[0]?.key ?? next);
    })(),
    (v) => typeof v === "string" && cardMonthOptions().some((m) => m.key === v),
  );
  const [filter, setFilter] = useState<string>("all");
  const [action, setAction] = useState<"usado" | "previsto" | null>(search.action ?? null);

  useEffect(() => {
    if (search.action) setAction(search.action);
  }, [search.action]);

  const closeAction = () => {
    setAction(null);
    if (search.action) navigate({ to: "/cartoes", search: {}, replace: true });
  };

  const activeFilter = filter !== "all" && !cards.some((c) => c.id === filter) ? "all" : filter;
  const summary = useMemo(() => cardSummary(state, month, activeFilter), [state, month, activeFilter]);

  const perCard = useMemo(
    () => cards.map((c) => ({ card: c, s: cardSummary(state, month, c.id) })),
    [cards, state, month],
  );

  /** Ajusta o total "já usado" de um cartão via lançamento manual. */
  const setUsedFor = (cardId: string, value: number) => {
    const s = cardSummary(state, month, cardId);
    const used = s.entries.filter((e) => e.status === "usado");
    const manual = used.find((e) => e.description === MANUAL_USED_LABEL);
    const others = used.filter((e) => e.id !== manual?.id).reduce((acc, e) => acc + e.amount, 0);
    const delta = Math.max(0, value - others);
    if (manual) {
      if (delta <= 0) removeCardEntry(manual.id);
      else updateCardEntry(manual.id, { amount: delta });
    } else if (delta > 0) {
      addCardEntry({ cardId, month, description: MANUAL_USED_LABEL, amount: delta, status: "usado" });
    }
  };


  return (
    <AppShell title="Cartões" subtitle="Simulação de faturas">
      {/* filtros de mês */}
      <div className="flex gap-2 overflow-x-auto -mx-4 px-4 no-scrollbar">
        {months.map((m) => (
          <button
            key={m.key}
            onClick={() => setMonth(m.key)}
            className={`press shrink-0 rounded-full border px-3.5 py-1.5 text-[11px] font-medium capitalize transition-all ${
              month === m.key
                ? "bg-foreground text-background border-transparent"
                : "bg-muted/50 text-muted-foreground"
            }`}
          >
            {monthNamesLong[m.month].slice(0, 3).toLowerCase()}
          </button>
        ))}
      </div>

      {/* filtros de cartão */}
      <div className="flex gap-2 overflow-x-auto -mx-4 px-4 pb-1 no-scrollbar">
        <button
          onClick={() => setFilter("all")}
          className={`press shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
            activeFilter === "all" ? "bg-foreground text-background border-transparent" : "bg-card"
          }`}
        >
          Todas as faturas
        </button>
        {cards.map((c) => {
          const active = activeFilter === c.id;
          return (
            <button
              key={c.id}
              onClick={() => setFilter(c.id)}
              className={`press shrink-0 flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
                active ? "bg-foreground text-background border-transparent" : "bg-card text-foreground"
              }`}
            >
                            <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ background: active ? "currentColor" : c.color }}
              />
              {c.name.replace("Cartão ", "")}
            </button>
          );
        })}
      </div>

      {cards.length === 0 ? (
        <div className="rounded-3xl border bg-card p-6 text-sm text-muted-foreground">
          Cadastre um cartão na aba Faturas para começar a simular.
        </div>
      ) : (
        <>
          <CardProgressCard
            summary={summary}
            shortValues={false}
            onSetUsed={activeFilter === "all"
              ? undefined
              : (value) => setUsedFor(activeFilter, value)}
            onUsedClick={activeFilter === "all" ? () => setAction("usado") : undefined}
            onForecastClick={() => setAction("previsto")}
          />


          {activeFilter === "all" && (
            <section className="rounded-3xl border bg-card p-5 shadow-soft">
              <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
                Por cartão
              </div>
              <ul className="mt-3 space-y-3.5">
                {perCard.map(({ card, s }) => (
                  <li key={card.id}>
                    <button
                      onClick={() => setFilter(card.id)}
                      className="press w-full text-left"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-medium truncate">
                          {card.name.replace("Cartão ", "")}
                        </span>
                        <span className="text-xs tabular-nums text-muted-foreground whitespace-nowrap">
                          {brl(s.simulated)} <span className="opacity-60">/ {brl(s.planned)}</span>
                        </span>
                      </div>
                      <CardProgressBar summary={s} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <EntriesList
            entries={summary.entries}
            cardName={(id) => cards.find((c) => c.id === id)?.name.replace("Cartão ", "") ?? ""}
            showCard={activeFilter === "all"}
            onToggle={(e) =>
              updateCardEntry(e.id, { status: e.status === "usado" ? "previsto" : "usado" })}
            onAmount={(id, amount) => updateCardEntry(id, { amount })}
            onRemove={removeCardEntry}
          />

          <p className="px-1 text-xs text-muted-foreground">
            Esta simulação é só acompanhamento: não altera a projeção do saldo. A fatura prevista vem
            do valor lançado na aba Faturas
            {activeFilter !== "all" && summary.card
              ? ` (${brl(plannedInvoice(state, summary.card.id, month))} neste mês)`
              : ""}.
          </p>
        </>
      )}

      <Sheet open={action !== null} onOpenChange={(o) => { if (!o) closeAction(); }}>
        <SheetContent side="bottom" className="rounded-t-3xl">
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
                  onSave={(v) => setUsedFor(card.id, v)}
                />
              ))}
            </div>
          ) : action === "previsto" ? (
            <div className="mt-2">
              <CardEntryForm
                cards={cards}
                defaultCardId={activeFilter === "all" ? (cards[0]?.id ?? "") : activeFilter}
                month={month}
                defaultStatus="previsto"
                onAdd={(entries) => entries.forEach(addCardEntry)}
                onDone={closeAction}
              />
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
    </AppShell>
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
        autoFocus={autoFocus}
        onFocus={() => setDigits("")}
        value={digits ? maskCents(digits) : ""}
        placeholder="R$ 0,00"
        onChange={(e) => setDigits(onlyDigits(e.target.value))}
        onBlur={() => onSave(centsToNumber(digits))}
        className="w-32 shrink-0 rounded-xl border bg-background px-2 py-1.5 text-right text-sm tabular-nums outline-none focus:ring-2 focus:ring-ring"
      />
    </div>
  );
}



function EntriesList({
  entries, showCard, cardName, onToggle, onAmount, onRemove,
}: {
  entries: CardEntry[];
  showCard: boolean;
  cardName: (id: string) => string;
  onToggle: (e: CardEntry) => void;
  onAmount: (id: string, amount: number) => void;
  onRemove: (id: string) => void;
}) {
  if (entries.length === 0) {
    return (
      <div className="rounded-3xl border bg-card p-5 text-sm text-muted-foreground">
        Nenhum gasto lançado neste mês.
      </div>
    );
  }
  return (
    <section className="rounded-3xl border bg-card shadow-soft overflow-hidden divide-y">
      {entries.map((e) => (
        <EntryRow
          key={e.id}
          entry={e}
          label={showCard ? cardName(e.cardId) : null}
          onToggle={() => onToggle(e)}
          onAmount={(v) => onAmount(e.id, v)}
          onRemove={() => onRemove(e.id)}
        />
      ))}
    </section>
  );
}

function EntryRow({
  entry, label, onToggle, onAmount, onRemove,
}: {
  entry: CardEntry;
  label: string | null;
  onToggle: () => void;
  onAmount: (v: number) => void;
  onRemove: () => void;
}) {
  const [digits, setDigits] = useState(() => numberToCents(entry.amount));
  const used = entry.status === "usado";
  return (
    <div className="flex items-center gap-2 px-4 py-3">
      <button
        onClick={onToggle}
        aria-label={used ? "Marcar como previsto" : "Marcar como já usado"}
        className="press grid h-8 w-8 shrink-0 place-items-center rounded-full"
        style={used
          ? { background: "var(--gauge-ok)", color: "var(--background)" }
          : { border: "1.5px dashed var(--muted-foreground)", color: "var(--muted-foreground)" }}
      >
        {used ? <Check className="h-4 w-4" /> : <Clock className="h-3.5 w-3.5" />}
      </button>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{entry.description}</div>
        <div className="text-[11px] text-muted-foreground truncate">
          {used ? "já usado" : "previsto"}{label ? ` · ${label}` : ""}
        </div>
      </div>
      <input
        inputMode="numeric"
        value={maskCents(digits)}
        onChange={(ev) => setDigits(onlyDigits(ev.target.value))}
        onBlur={() => onAmount(centsToNumber(digits))}
        className="w-28 shrink-0 rounded-xl border bg-background px-2 py-1.5 text-right text-sm tabular-nums outline-none focus:ring-2 focus:ring-ring"
      />
      <button
        onClick={onRemove}
        aria-label="Excluir"
        className="press grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:text-expense"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );
}
