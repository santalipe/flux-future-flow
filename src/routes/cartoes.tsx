import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Check, Clock, Plus, Trash2 } from "lucide-react";
import { AppShell } from "@/components/finance/AppShell";
import { useFinance } from "@/lib/finance/store";
import {
  brl, centsToNumber, maskCents, monthNamesLong, numberToCents, onlyDigits,
} from "@/lib/finance/calc";
import {
  cardCategories, cardMonthOptions, cardSummary, nextMonthKey, plannedInvoice,
} from "@/lib/finance/cards";
import type { CardEntry } from "@/lib/finance/types";

export const Route = createFileRoute("/cartoes")({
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
  const { addCardEntry, updateCardEntry, removeCardEntry } = state;
  const cards = useMemo(() => cardCategories(state), [state]);
  const months = useMemo(() => cardMonthOptions(), []);
  const [month, setMonth] = useState(() => {
    const next = nextMonthKey();
    const opts = cardMonthOptions();
    return opts.some((m) => m.key === next) ? next : (opts[0]?.key ?? next);
  });
  const [filter, setFilter] = useState<string>("all");

  const activeFilter = filter !== "all" && !cards.some((c) => c.id === filter) ? "all" : filter;
  const summary = useMemo(() => cardSummary(state, month, activeFilter), [state, month, activeFilter]);
  const accent = summary.card?.color ?? "var(--foreground)";

  const perCard = useMemo(
    () => cards.map((c) => ({ card: c, s: cardSummary(state, month, c.id) })),
    [cards, state, month],
  );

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
                active ? "border-transparent" : "bg-card text-foreground"
              }`}
              style={active ? { background: c.color, color: "#fff" } : undefined}
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ background: active ? "rgba(255,255,255,.85)" : c.color }}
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
          <ProgressCard
            summary={summary}
            accent={accent}
            onSetUsed={activeFilter === "all" ? undefined : (value) => {
              const used = summary.entries.filter((e) => e.status === "usado");
              const manual = used.find((e) => e.description === MANUAL_USED_LABEL);
              const others = used
                .filter((e) => e.id !== manual?.id)
                .reduce((s, e) => s + e.amount, 0);
              const delta = Math.max(0, value - others);
              if (manual) {
                if (delta <= 0) removeCardEntry(manual.id);
                else updateCardEntry(manual.id, { amount: delta });
              } else if (delta > 0) {
                addCardEntry({
                  cardId: activeFilter,
                  month,
                  description: MANUAL_USED_LABEL,
                  amount: delta,
                  status: "usado",
                });
              }
            }}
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
                      <Bar summary={s} color={card.color} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <AddEntry
            cards={cards.map((c) => ({ id: c.id, name: c.name }))}
            defaultCardId={activeFilter === "all" ? cards[0]!.id : activeFilter}
            onAdd={(e) => addCardEntry({ ...e, month })}
          />

          <EntriesList
            entries={summary.entries}
            cardName={(id) => cards.find((c) => c.id === id)?.name.replace("Cartão ", "") ?? ""}
            cardColor={(id) => cards.find((c) => c.id === id)?.color ?? "#94a3b8"}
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
    </AppShell>
  );
}

function Bar({
  summary, color,
}: {
  summary: { usedPct: number; simulatedPct: number };
  color: string;
}) {
  const used = Math.min(100, summary.usedPct);
  const forecast = Math.min(100 - used, Math.max(0, summary.simulatedPct - summary.usedPct));
  const over = summary.simulatedPct > 100;
  return (
    <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-muted">
      <div className="flex h-full">
        <div style={{ width: `${used}%`, background: over ? "var(--expense)" : color }} />
        <div
          style={{
            width: `${forecast}%`,
            backgroundImage: `repeating-linear-gradient(135deg, ${color} 0 4px, transparent 4px 8px)`,
            opacity: 0.75,
          }}
        />
      </div>
    </div>
  );
}

const MANUAL_USED_LABEL = "Valor atual da fatura";

function ProgressCard({
  summary, accent, onSetUsed,
}: {
  summary: ReturnType<typeof cardSummary>;
  accent: string;
  onSetUsed?: (value: number) => void;
}) {
  const over = summary.remaining < 0;
  return (
    <section className="rounded-3xl border bg-card p-5 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
            Fatura prevista
          </div>
          <div className="mt-0.5 text-3xl font-semibold tabular-nums tracking-tight">
            {brl(summary.planned)}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Simulado</div>
          <div
            className="text-lg font-semibold tabular-nums"
            style={{ color: over ? "var(--expense)" : accent }}
          >
            {brl(summary.simulated)}
          </div>
        </div>
      </div>

      <Bar summary={summary} color={accent} />

      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <Stat label="Já usado" value={summary.used} onSave={onSetUsed} />
        <Stat label="Previsto" value={summary.forecast} />
        <Stat
          label={over ? "Estourou" : "Ainda cabe"}
          value={Math.abs(summary.remaining)}
          tone={over ? "text-expense" : "text-income"}
        />
      </div>
    </section>
  );
}

function Stat({
  label, value, tone, onSave,
}: {
  label: string;
  value: number;
  tone?: string;
  onSave?: (value: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [digits, setDigits] = useState("");

  const start = () => {
    setDigits(value > 0 ? numberToCents(value) : "");
    setEditing(true);
  };
  const commit = () => {
    onSave?.(centsToNumber(digits));
    setEditing(false);
  };

  return (
    <div className="rounded-2xl bg-muted/40 px-2 py-2.5">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      {onSave && editing ? (
        <input
          autoFocus
          inputMode="numeric"
          value={digits ? maskCents(digits) : ""}
          placeholder="R$ 0,00"
          onChange={(e) => setDigits(onlyDigits(e.target.value))}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") setEditing(false);
          }}
          className="mt-0.5 w-full rounded-lg bg-background px-1 py-0.5 text-center text-sm font-semibold tabular-nums outline-none ring-2 ring-ring"
        />
      ) : onSave ? (
        <button
          type="button"
          onClick={start}
          className="press mt-0.5 w-full text-sm font-semibold tabular-nums underline decoration-dotted decoration-muted-foreground/50 underline-offset-4"
        >
          {brl(value)}
        </button>
      ) : (
        <div className={`mt-0.5 text-sm font-semibold tabular-nums ${tone ?? ""}`}>{brl(value)}</div>
      )}
    </div>
  );
}

function AddEntry({
  cards, defaultCardId, onAdd,
}: {
  cards: { id: string; name: string }[];
  defaultCardId: string;
  onAdd: (e: Omit<CardEntry, "id" | "month">) => void;
}) {
  const [description, setDescription] = useState("");
  const [digits, setDigits] = useState("");
  const [status, setStatus] = useState<CardEntry["status"]>("usado");
  const [cardId, setCardId] = useState(defaultCardId);
  const effectiveCard = cards.some((c) => c.id === cardId) ? cardId : defaultCardId;
  const amount = centsToNumber(digits);

  return (
    <section className="rounded-3xl border bg-card p-5 shadow-soft space-y-3">
      <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
        Novo lançamento
      </div>
      <input
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="Ex.: mercado, farmácia, assinatura"
        className="w-full rounded-2xl border bg-background px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
      />
      <div className="flex gap-2">
        <input
          inputMode="numeric"
          value={digits ? maskCents(digits) : ""}
          onChange={(e) => setDigits(onlyDigits(e.target.value))}
          placeholder="R$ 0,00"
          className="flex-1 rounded-2xl border bg-background px-4 py-2.5 text-sm tabular-nums outline-none focus:ring-2 focus:ring-ring"
        />
        <select
          value={effectiveCard}
          onChange={(e) => setCardId(e.target.value)}
          className="rounded-2xl border bg-background px-3 py-2.5 text-sm outline-none"
        >
          {cards.map((c) => (
            <option key={c.id} value={c.id}>{c.name.replace("Cartão ", "")}</option>
          ))}
        </select>
      </div>
      <div className="flex gap-2">
        {(["usado", "previsto"] as const).map((s) => (
          <button
            key={s}
            onClick={() => setStatus(s)}
            className={`press flex-1 rounded-full border px-3 py-2 text-xs font-medium capitalize transition-colors ${
              status === s ? "bg-foreground text-background border-transparent" : "bg-muted/40 text-muted-foreground"
            }`}
          >
            {s === "usado" ? "já gastei" : "ainda vou gastar"}
          </button>
        ))}
      </div>
      <button
        disabled={amount <= 0}
        onClick={() => {
          onAdd({
            cardId: effectiveCard,
            description: description.trim() || (status === "usado" ? "Gasto" : "Previsto"),
            amount,
            status,
          });
          setDescription("");
          setDigits("");
        }}
        className="press flex w-full items-center justify-center gap-1.5 rounded-full bg-foreground px-4 py-2.5 text-sm font-medium text-background disabled:opacity-40"
      >
        <Plus className="h-4 w-4" /> adicionar
      </button>
    </section>
  );
}

function EntriesList({
  entries, showCard, cardName, cardColor, onToggle, onAmount, onRemove,
}: {
  entries: CardEntry[];
  showCard: boolean;
  cardName: (id: string) => string;
  cardColor: (id: string) => string;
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
          color={cardColor(e.cardId)}
          onToggle={() => onToggle(e)}
          onAmount={(v) => onAmount(e.id, v)}
          onRemove={() => onRemove(e.id)}
        />
      ))}
    </section>
  );
}

function EntryRow({
  entry, label, color, onToggle, onAmount, onRemove,
}: {
  entry: CardEntry;
  label: string | null;
  color: string;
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
        style={used ? { background: color, color: "#fff" } : { border: `1.5px dashed ${color}`, color }}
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
