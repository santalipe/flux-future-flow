import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown, ArrowUp, Check, ChevronDown, Pencil, Plus, Settings2, Trash2, X,
} from "lucide-react";
import { usePersistedState } from "@/lib/use-persisted-state";
import { AppShell } from "@/components/finance/AppShell";
import { FilterDock, FilterDockRow, HomeDockButton } from "@/components/finance/FilterDock";
import { QuickAddTrigger } from "@/components/finance/QuickAddFab";
import { useKeyboardInset, scrollFieldIntoView } from "@/lib/use-keyboard-inset";
import { CardProgressBar, CardProgressCard, MANUAL_USED_LABEL } from "@/components/finance/CardProgressCard";
import { CardCategorySelect } from "@/components/finance/CardCategorySelect";
import { CardActionSheet, setCardUsedTotal } from "@/components/finance/CardActionSheet";

import { SwipeRow } from "@/components/finance/SwipeRow";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useFinance } from "@/lib/finance/store";
import {
  centsToNumber, currentDateParts, daysInMonth, isoDate, maskCents,
  monthLabelRel, monthOfISO, numberToCents, onlyDigits, yearOfISO,
} from "@/lib/finance/calc";
import { useBrl } from "@/lib/finance/money";
import { cardCategories, cardEntrySeries, cardEntrySeriesCount, cardMonthOptions, cardSummary, nextMonthKey, plannedInvoice } from "@/lib/finance/cards";
import { removeCardEntriesWithUndo } from "@/lib/finance/undo";
import type { CardEntry, Category } from "@/lib/finance/types";

export const Route = createFileRoute("/cartoes")({
  validateSearch: (search: Record<string, unknown>): { action?: "usado" | "previsto" } => ({
    action: search.action === "usado" || search.action === "previsto"
      ? (search.action as "usado" | "previsto")
      : undefined,
  }),

  head: () => ({
    meta: [
      { title: "Simulação de cartões · Ora" },
      { name: "description", content: "Acompanhe quanto já foi usado da fatura de cada cartão, edite a fatura projetada de cada mês e simule os gastos que ainda faltam." },
      { property: "og:title", content: "Simulação de cartões · Ora" },
      { property: "og:description", content: "Fatura projetada, valor já usado e simulação dos gastos, por cartão e por mês." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CartoesPage,
});

const DEFAULT_DUE_DAY = 10;

function CartoesPage() {
  const state = useFinance();
  const brl = useBrl();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const {
    transactions, updateCardEntryScope, removeCardEntries, restoreCardEntries,
    updateTransaction, updateTransactionsByCategory,
    addCategory, updateCategory, removeCategory,
  } = state;
  const cards = useMemo(() => cardCategories(state), [state]);
  const months = useMemo(() => cardMonthOptions(), []);
  const { year } = useMemo(() => currentDateParts(), []);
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
  const [managing, setManaging] = useState(false);
  const [action, setAction] = useState<"usado" | "previsto" | null>(search.action ?? null);
  const [plannedOpen, setPlannedOpen] = usePersistedState<boolean>(
    "ora.cardPlannedOpen",
    false,
    (v) => typeof v === "boolean",
  );
  const [perCardOpen, setPerCardOpen] = usePersistedState<boolean>(
    "ora.cardPerCardOpen",
    false,
    (v) => typeof v === "boolean",
  );
  const [editingInvoice, setEditingInvoice] = useState<{ cardId: string; name: string; monthKey: string } | null>(null);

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

  /** Ao mudar o vencimento, realinha as faturas já lançadas do cartão. */
  function applyDueDay(cardId: string, dueDay: number) {
    updateCategory(cardId, { dueDay });
    transactions
      .filter((t) => t.categoryId === cardId && t.type === "despesa" && !t.scenarioId)
      .forEach((t) => {
        const y = yearOfISO(t.date);
        const m = monthOfISO(t.date);
        updateTransaction(t.id, { date: isoDate(y, m, Math.min(dueDay, daysInMonth(y, m))) });
      });
  }

  function move(cardId: string, dir: -1 | 1) {
    const i = cards.findIndex((c) => c.id === cardId);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= cards.length) return;
    const next = [...cards];
    [next[i], next[j]] = [next[j], next[i]];
    next.forEach((c, idx) => updateCategory(c.id, { order: idx }));
  }

  /** Ajusta o total "já usado" de um cartão via lançamento manual. */
  const setUsedFor = (cardId: string, value: number) => setCardUsedTotal(state, month, cardId, value);

  /** Ajusta o valor total da fatura lançada de um cartão no mês indicado. */
  function setCardInvoiceTotal(cardId: string, value: number, monthKey: string = month) {
    const invoices = transactions
      .filter((t) =>
        t.type === "despesa" && !t.scenarioId
        && t.categoryId === cardId && t.date.slice(0, 7) === monthKey)
      .sort((a, b) => b.amount - a.amount);
    if (invoices.length > 0) {
      const [first, ...rest] = invoices;
      updateTransaction(first.id, { amount: Math.max(0, value) });
      rest.forEach((t) => updateTransaction(t.id, { amount: 0 }));
      return;
    }
    if (value <= 0) return;
    const card = cards.find((c) => c.id === cardId);
    const dueDay = card?.dueDay ?? DEFAULT_DUE_DAY;
    const y = Number(monthKey.slice(0, 4));
    const m = Number(monthKey.slice(5, 7)) - 1;
    const short = card?.name.replace("Cartão ", "") ?? "";
    const account =
      state.accounts.find((a) => a.name.toLowerCase() === short.toLowerCase())
      ?? state.accounts.find((a) => a.kind === "conta")
      ?? state.accounts[0];
    if (!account) return;
    state.addTransaction({
      type: "despesa",
      description: `Fatura ${short}`.trim(),
      amount: value,
      date: isoDate(y, m, Math.min(dueDay, daysInMonth(y, m))),
      categoryId: cardId,
      accountId: account.id,
    });
  }

  const editingMonthLabel = monthLabelRel(
    months.find((m) => m.key === month)?.rel ?? 0,
    year,
  );

  return (
    <AppShell title="Cartões" subtitle="Faturas e simulação">
      {cards.length === 0 ? (
        <div className="rounded-3xl border bg-card p-6 text-sm text-muted-foreground">
          Nenhum cartão cadastrado. Use “gerenciar cartões” no fim da página para adicionar.
        </div>
      ) : (
        <>
          <div className="overflow-hidden rounded-3xl border bg-card shadow-card">
          <CardProgressCard
            summary={summary}
            shortValues={false}
            className="rounded-none border-0 shadow-none"
            onSetUsed={activeFilter === "all"
              ? undefined
              : (value) => setUsedFor(activeFilter, value)}
            onUsedClick={activeFilter === "all" ? () => setAction("usado") : undefined}
            onForecastClick={() => setAction("previsto")}
          />

          {/* Valor total da fatura de cada cartão no mês (não sincronizado com a tela inicial) */}
          <div className="border-t">
            <button
              type="button"
              onClick={() => setPlannedOpen((v) => !v)}
              aria-expanded={plannedOpen}
              aria-label="Total da fatura por cartão"
              className="press flex w-full items-center justify-end px-5 py-2.5 text-muted-foreground hover:bg-muted/20"
            >
              <ChevronDown
                className={`h-4 w-4 transition-transform ${plannedOpen ? "rotate-180" : ""}`}
              />
            </button>
            {plannedOpen && (
              activeFilter === "all" ? (
                <ul className="px-5 pb-5">
                  {cards.map((c) => {
                    const total = plannedInvoice(state, c.id, month);
                    return (
                      <li
                        key={c.id}
                        className="flex items-center justify-between gap-3 py-1.5"
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ background: c.color }}
                          />
                          <span className="truncate text-[13px] text-foreground">
                            {c.name.replace("Cartão ", "")}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          <span className="w-28 text-right text-[13px] tabular-nums text-foreground">
                            {brl(total)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setEditingInvoice({ cardId: c.id, name: c.name, monthKey: month })}
                            aria-label={`Editar fatura de ${c.name.replace("Cartão ", "")}`}
                            className="press grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                (() => {
                  const card = cards.find((c) => c.id === activeFilter);
                  if (!card) return null;
                  return (
                    <ul className="px-5 pb-5">
                      {months.map((m) => {
                        const total = plannedInvoice(state, card.id, m.key);
                        return (
                          <li
                            key={m.key}
                            className="flex items-center justify-between gap-3 py-1.5"
                          >
                            <span className="min-w-0 truncate text-[13px] capitalize text-foreground">
                              {monthLabelRel(m.rel, year)}
                            </span>
                            <span className="flex shrink-0 items-center gap-1.5">
                              <span className="w-28 text-right text-[13px] tabular-nums text-foreground">
                                {brl(total)}
                              </span>
                              <button
                                type="button"
                                onClick={() => setEditingInvoice({ cardId: card.id, name: card.name, monthKey: m.key })}
                                aria-label={`Editar fatura de ${card.name.replace("Cartão ", "")} em ${monthLabelRel(m.rel, year)}`}
                                className="press grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  );
                })()
              )
            )}
          </div>
          </div>

          {activeFilter === "all" && (
            <section className="rounded-3xl border bg-card shadow-soft overflow-hidden">
              <button
                type="button"
                onClick={() => setPerCardOpen((v) => !v)}
                aria-expanded={perCardOpen}
                className="press flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
              >
                <span className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
                  Por cartão
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${perCardOpen ? "rotate-180" : ""}`}
                />
              </button>
              {perCardOpen && (
                <ul className="divide-y">
                  {perCard.map(({ card, s }) => (
                    <li key={card.id} className="px-5 py-4">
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
              )}
            </section>
          )}

          <EntriesList
            entries={summary.entries}
            allEntries={state.cardEntries}
            categories={state.categories}
            cardName={(id) => cards.find((c) => c.id === id)?.name.replace("Cartão ", "") ?? ""}
            showCard={activeFilter === "all"}
            onUpdate={(e, patch, scope) => updateCardEntryScope(e.id, patch, scope)}
            onRemove={(e, scope) => {
              const targets = cardEntrySeries(e, state.cardEntries, scope);
              removeCardEntriesWithUndo(targets, removeCardEntries, restoreCardEntries);
            }}
          />

          </>
      )}



      {managing && (
        <ManageCards
          cards={cards}
          onRename={(id, name) => {
            updateCategory(id, { name });
            updateTransactionsByCategory(id, {
              description: `Fatura ${name.replace("Cartão ", "")}`,
            });
          }}
          onChangeColor={(id, color) => updateCategory(id, { color })}
          onChangeDueDay={applyDueDay}
          onMove={move}
          onDelete={(id) => {
            removeCategory(id);
            if (filter === id) setFilter("all");
          }}
          onCreate={(name) => {
            const color = `#${Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, "0")}`;
            addCategory({
              name, kind: "despesa", color, isCard: true,
              dueDay: DEFAULT_DUE_DAY, order: cards.length,
            });
          }}
        />
      )}

      {/* filtros flutuantes — fixos na base da tela */}
      <FilterDock>
        <FilterDockRow>
          <HomeDockButton />
          <QuickAddTrigger dock />
          {months.map((m) => (
            <button
              key={m.key}
              onClick={() => setMonth(m.key)}
              className={`press h-10 shrink-0 rounded-full border px-4 text-xs font-medium capitalize transition-all ${
                month === m.key
                  ? "bg-foreground text-background border-transparent"
                  : "bg-muted/50 text-muted-foreground"
              }`}
            >
              {monthLabelRel(m.rel, year)}
            </button>
          ))}
        </FilterDockRow>

        <FilterDockRow>
          <button
            onClick={() => setFilter("all")}
            className={`press h-10 shrink-0 rounded-full border px-4 text-xs font-medium transition-colors ${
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
                className={`press h-10 shrink-0 flex items-center gap-1.5 rounded-full border px-4 text-xs font-medium transition-colors ${active ? "border-transparent" : "bg-card text-foreground"}`}
                style={active
                  ? {
                      background: c.color,
                      borderColor: c.color,
                      color: "#fff",
                      boxShadow: `0 4px 14px ${c.color}59`,
                    }
                  : undefined}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={active
                    ? { background: "#fff", boxShadow: "0 0 0 2px rgba(255,255,255,0.35)" }
                    : { background: c.color }}
                />
                {c.name.replace("Cartão ", "")}
              </button>
            );
          })}
          <button
            onClick={() => setManaging((v) => !v)}
            className={`press h-10 shrink-0 inline-flex items-center gap-1.5 rounded-full border px-4 text-xs font-medium transition-colors ${
              managing ? "bg-foreground text-background border-foreground" : "bg-card text-foreground"
            }`}
          >
            <Settings2 className="h-3.5 w-3.5" />
            {managing ? "concluir" : "gerenciar cartões"}
          </button>
        </FilterDockRow>
      </FilterDock>

      <CardActionSheet
        action={action}
        month={month}
        defaultCardId={activeFilter === "all" ? undefined : activeFilter}
        onClose={closeAction}
      />

      {editingInvoice && (
        <InvoiceEditSheet
          cardName={editingInvoice.name.replace("Cartão ", "")}
          color={cards.find((c) => c.id === editingInvoice.cardId)?.color}
          monthLabel={monthLabelRel(
            months.find((m) => m.key === editingInvoice.monthKey)?.rel ?? 0,
            year,
          )}
          current={plannedInvoice(state, editingInvoice.cardId, editingInvoice.monthKey)}
          onSave={(v) => setCardInvoiceTotal(editingInvoice.cardId, v, editingInvoice.monthKey)}
          onClose={() => setEditingInvoice(null)}
        />
      )}
    </AppShell>
  );
}

/** Edita o valor total da fatura lançada de um cartão no mês. */
function InvoiceEditSheet({
  cardName, color, monthLabel, current, onSave, onClose,
}: {
  cardName: string;
  color?: string;
  monthLabel: string;
  current: number;
  onSave: (v: number) => void;
  onClose: () => void;
}) {
  const kb = useKeyboardInset();
  const [digits, setDigits] = useState(() => (current > 0 ? numberToCents(current) : ""));
  useEffect(() => { setDigits(current > 0 ? numberToCents(current) : ""); }, [current]);
  const save = () => {
    onSave(centsToNumber(digits));
    onClose();
  };
  return (
    <Sheet open onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent
        side="bottom"
        className="rounded-t-3xl max-h-[85dvh] overflow-y-auto"
        style={{ paddingBottom: kb > 0 ? kb + 16 : undefined }}
      >
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2.5">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ background: color }}
            />
            Fatura {cardName} · <span className="capitalize">{monthLabel}</span>
          </SheetTitle>
        </SheetHeader>
        <div className="mt-2 space-y-3">
          <input
            inputMode="numeric"
            onFocus={(e) => { setDigits(""); scrollFieldIntoView(e.currentTarget); }}
            value={digits ? maskCents(digits) : ""}
            placeholder="R$ 0,00"
            onChange={(e) => setDigits(onlyDigits(e.target.value))}
            onBlur={() => onSave(centsToNumber(digits))}
            className="h-12 w-full rounded-2xl border bg-background px-4 text-right text-lg font-semibold tabular-nums outline-none focus:ring-2 focus:ring-ring"
          />
          <Button onClick={save} className="h-11 w-full rounded-2xl">
            Salvar
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function EntriesList({
  entries, allEntries, categories, showCard, cardName, onUpdate, onRemove,
}: {
  entries: CardEntry[];
  allEntries: CardEntry[];
  categories: Category[];
  showCard: boolean;
  cardName: (id: string) => string;
  onUpdate: (entry: CardEntry, patch: Partial<CardEntry>, scope: "one" | "future" | "all") => void;
  onRemove: (entry: CardEntry, scope: "one" | "future" | "all") => void;
}) {
  const brl = useBrl();
  const [editing, setEditing] = useState<CardEntry | null>(null);
  const [openGroups, setOpenGroups] = usePersistedState<Record<string, boolean>>(
    "ora.cardEntryGroupsOpen",
    {},
    (v) => !!v && typeof v === "object",
  );
  /** O "valor atual da fatura" é editado no card de cima, não é um item da lista. */
  const listed = useMemo(
    () => entries.filter((e) => e.description !== MANUAL_USED_LABEL),
    [entries],
  );
  const groups = useMemo(() => {
    const map = new Map<string, {
      key: string; title: string; planned: number; used: number; remaining: number; total: number; items: CardEntry[];
    }>();
    for (const e of listed) {
      const cat = e.categoryId ? categories.find((c) => c.id === e.categoryId) : undefined;
      const key = cat?.id ?? "uncategorized";
      const title = cat?.name ?? "Sem categoria";
      const g = map.get(key) ?? { key, title, planned: 0, used: 0, remaining: 0, total: 0, items: [] };
      if (e.status === "usado") g.used += e.amount;
      else g.planned += e.amount;
      g.items.push(e);
      map.set(key, g);
    }
    const list = [...map.values()];
    // O já usado consome o previsto inicial; só a diferença permanece a usar.
    for (const g of list) {
      g.remaining = Math.max(0, g.planned - g.used);
      g.total = Math.max(g.planned, g.used);
    }
    return list.sort((a, b) => b.total - a.total || a.title.localeCompare(b.title));
  }, [categories, listed]);

  if (listed.length === 0) {
    return (
      <div className="rounded-3xl border bg-card p-5 text-sm text-muted-foreground">
        Nenhum gasto lançado neste mês.
      </div>
    );
  }

  return (
    <>
      <section className="rounded-3xl border bg-card shadow-soft overflow-hidden divide-y">
        {groups.map((g) => {
          const open = openGroups[g.key] ?? true;
          return (
            <div key={g.key}>
              <button
                type="button"
                onClick={() => setOpenGroups((p) => ({ ...p, [g.key]: !open }))}
                aria-expanded={open}
                className="press w-full bg-muted/30 px-4 py-3 text-left"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "" : "-rotate-90"}`} />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">{g.title}</span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">{brl(g.remaining)}</span>
                </span>
              </button>
              {open && (
                <>
                  <span className="grid grid-cols-4 gap-2 bg-muted/30 px-4 pb-3 pt-1 text-center tabular-nums">
                    <CategoryMetric label="Prev. inicial" value={brl(g.planned)} />
                    <CategoryMetric label="Usado" value={brl(g.used)} />
                    <CategoryMetric label="Prev. a usar" value={brl(g.remaining)} />
                    <CategoryMetric label="Atingimento" value={`${g.planned > 0 ? Math.round((g.used / g.planned) * 100) : (g.used > 0 ? 100 : 0)}%`} />
                  </span>
                  <ul className="divide-y">
                  {g.items.map((e) => (
                    <EntryRow
                      key={e.id}
                      entry={e}
                      seriesCount={cardEntrySeriesCount(e, allEntries)}
                      label={showCard ? cardName(e.cardId) : null}
                      onEdit={() => setEditing(e)}
                      onRemove={(scope) => onRemove(e, scope)}
                    />
                  ))}
                  </ul>
                </>
              )}
            </div>
          );
        })}
      </section>
      <CardEntryEditSheet
        entry={editing}
        entries={allEntries}
        categories={categories.filter((c) => !c.isCard && (c.kind === "despesa" || c.kind === "both"))}
        onUpdate={onUpdate}
        onClose={() => setEditing(null)}
      />
    </>
  );
}

function CategoryMetric({ label, value }: { label: string; value: string }) {
  return (
    <span className="min-w-0">
      <span className="block text-[9px] leading-tight text-muted-foreground">{label}</span>
      <span className="mt-0.5 block truncate text-[11px] font-semibold leading-tight text-muted-foreground">
        {value}
      </span>
    </span>
  );
}

function EntryRow({
  entry, seriesCount, label, onEdit, onRemove,
}: {
  entry: CardEntry;
  seriesCount: number;
  label: string | null;
  onEdit: () => void;
  onRemove: (scope: "one" | "future" | "all") => void;
}) {
  const brl = useBrl();
  const [confirming, setConfirming] = useState(false);
  const hasGroup = seriesCount > 1;
  const remove = (scope: "one" | "future" | "all") => {
    onRemove(scope);
    setConfirming(false);
  };
  return (
    <>
      <SwipeRow
        actions={
          <>
            <button
              type="button"
              onClick={onEdit}
              aria-label="Editar"
              className="h-9 w-9 grid place-items-center rounded-full bg-muted"
            >
              <Pencil className="h-4 w-4 text-muted-foreground" />
            </button>
            <button
              type="button"
              onClick={() => (hasGroup ? setConfirming(true) : remove("one"))}
              aria-label="Concluído"
              className="h-9 w-9 grid place-items-center rounded-full bg-income-soft"
            >
              <Check className="h-4 w-4 text-income" />
            </button>
          </>
        }
      >
        <div className="flex items-center gap-2 px-4 py-3">
          <button
            type="button"
            onClick={() => remove("one")}
            aria-label="Concluído somente desta fatura"
            className="press grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground/40 transition-colors hover:bg-muted/40 hover:text-income"
          >
            <Check className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={onEdit} className="min-w-0 flex-1 text-left">
            <div className="truncate text-sm font-medium">{entry.description}</div>
            {label && <div className="text-[11px] text-muted-foreground">{label}</div>}
          </button>
          <button
            type="button"
            onClick={onEdit}
            className="w-28 shrink-0 text-right text-sm font-semibold tabular-nums underline decoration-dotted decoration-muted-foreground/50 underline-offset-4"
          >
            {brl(entry.amount)}
          </button>
        </div>
      </SwipeRow>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent className="max-w-sm rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Concluir item</AlertDialogTitle>
            <AlertDialogDescription>
              Aplicar também nos itens com o mesmo nome nas próximas faturas?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="grid gap-2">
            <Button variant="outline" className="h-11 rounded-2xl justify-start" onClick={() => remove("one")}>Só este</Button>
            <Button variant="outline" className="h-11 rounded-2xl justify-start" onClick={() => remove("future")}>Este e próximos</Button>
            <Button variant="destructive" className="h-11 rounded-2xl justify-start" onClick={() => remove("all")}>Todos da série</Button>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-2xl">Cancelar</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function CardEntryEditSheet({
  entry, entries, categories, onUpdate, onClose,
}: {
  entry: CardEntry | null;
  entries: CardEntry[];
  categories: Category[];
  onUpdate: (entry: CardEntry, patch: Partial<CardEntry>, scope: "one" | "future" | "all") => void;
  onClose: () => void;
}) {
  const [description, setDescription] = useState("");
  const [digits, setDigits] = useState("");
  const [status, setStatus] = useState<CardEntry["status"]>("previsto");
  const [categoryId, setCategoryId] = useState("");
  const [scope, setScope] = useState<"one" | "future" | "all">("future");

  useEffect(() => {
    if (!entry) return;
    setDescription(entry.description);
    setDigits(numberToCents(entry.amount));
    setStatus(entry.status);
    setCategoryId(entry.categoryId ?? "");
    setScope("future");
  }, [entry]);

  if (!entry) return null;
  const hasGroup = cardEntrySeriesCount(entry, entries) > 1;

  const save = () => {
    const amount = centsToNumber(digits);
    if (!description.trim() || amount <= 0) return;
    onUpdate(
      entry,
      { description: description.trim(), amount, status, categoryId: categoryId || undefined },
      hasGroup ? scope : "one",
    );
    onClose();
  };

  return (
    <Sheet open onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent side="bottom" className="rounded-t-3xl max-h-[85dvh] overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Editar item da fatura</SheetTitle>
        </SheetHeader>
        <div className="mt-4 space-y-3">
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-2xl border bg-background px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
            placeholder="Descrição"
          />
          <input
            inputMode="numeric"
            value={digits ? `R$ ${maskCents(digits)}` : ""}
            onFocus={() => setDigits("")}
            onChange={(e) => setDigits(onlyDigits(e.target.value))}
            className="w-full rounded-2xl border bg-background px-4 py-2.5 text-sm font-semibold tabular-nums outline-none focus:ring-2 focus:ring-ring"
            placeholder="R$ 0,00"
          />
          <div className="grid grid-cols-2 gap-2">
            {(["usado", "previsto"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatus(s)}
                className={`press rounded-full border px-3 py-2 text-xs font-medium transition-colors ${
                  status === s ? "bg-foreground text-background border-transparent" : "bg-muted/40 text-muted-foreground"
                }`}
              >
                {s === "usado" ? "já usado" : "previsto"}
              </button>
            ))}
          </div>
          <CardCategorySelect value={categoryId} onChange={setCategoryId} />

          {hasGroup && (
            <div className="rounded-2xl bg-muted/60 p-3 space-y-2">
              <div className="text-sm font-medium">Aplicar alteração em</div>
              <p className="text-[11px] text-muted-foreground">Itens com o mesmo nome neste cartão.</p>
              <div className="grid grid-cols-3 gap-2">
                {([
                  ["one", "Só este"], ["future", "Este e próximos"], ["all", "Todos"],
                ] as const).map(([v, label]) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setScope(v)}
                    className={`rounded-xl px-2 py-2 text-[11px] font-medium transition-all ${
                      scope === v ? "bg-foreground text-background" : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <Button onClick={save} className="h-12 w-full rounded-2xl">Salvar alterações</Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function ManageCards({
  cards, onRename, onChangeColor, onChangeDueDay, onMove, onDelete, onCreate,
}: {
  cards: Category[];
  onRename: (id: string, name: string) => void;
  onChangeColor: (id: string, color: string) => void;
  onChangeDueDay: (id: string, day: number) => void;
  onMove: (id: string, dir: -1 | 1) => void;
  onDelete: (id: string) => void;
  onCreate: (name: string) => void;
}) {
  const [newName, setNewName] = useState("");
  return (
    <section className="rounded-3xl border bg-card shadow-soft overflow-hidden">
      <header className="px-4 py-3 bg-muted/40 text-sm font-semibold">Cartões</header>
      <ul className="divide-y">
        {cards.map((c, i) => (
          <CardRow
            key={c.id}
            card={c}
            first={i === 0}
            last={i === cards.length - 1}
            onRename={onRename}
            onChangeColor={onChangeColor}
            onChangeDueDay={onChangeDueDay}
            onMove={onMove}
            onDelete={onDelete}
          />
        ))}
        {cards.length === 0 && (
          <li className="px-4 py-3 text-xs text-muted-foreground">Nenhum cartão ainda.</li>
        )}
      </ul>
      <div className="flex items-center gap-2 px-3 py-2 border-t">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Novo cartão (ex.: Cartão XP)"
          className="flex-1 min-w-0 rounded-lg border bg-background px-2 py-1.5 text-sm focus:outline-none"
        />
        <button
          onClick={() => {
            const n = newName.trim();
            if (!n) return;
            onCreate(n);
            setNewName("");
          }}
          className="inline-flex items-center gap-1 rounded-full bg-foreground text-background px-3 py-1.5 text-xs font-medium"
        >
          <Plus className="h-3.5 w-3.5" /> adicionar
        </button>
      </div>
    </section>
  );
}

function CardRow({
  card, first, last, onRename, onChangeColor, onChangeDueDay, onMove, onDelete,
}: {
  card: Category;
  first: boolean;
  last: boolean;
  onRename: (id: string, name: string) => void;
  onChangeColor: (id: string, color: string) => void;
  onChangeDueDay: (id: string, day: number) => void;
  onMove: (id: string, dir: -1 | 1) => void;
  onDelete: (id: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(card.name);

  function commit() {
    const n = name.trim();
    if (n && n !== card.name) onRename(card.id, n);
    setEditing(false);
  }

  return (
    <li className="px-4 py-3 space-y-2">
      <div className="flex items-center gap-3">
        <label
          className="relative h-6 w-6 rounded-full shrink-0 cursor-pointer ring-1 ring-black/10"
          style={{ background: card.color }}
          aria-label="Cor do cartão"
        >
          <input
            type="color"
            value={card.color}
            onChange={(e) => onChangeColor(card.id, e.target.value)}
            className="sr-only"
          />
        </label>
        {editing ? (
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && commit()}
            className="flex-1 min-w-0 rounded-lg border bg-background px-2 py-1.5 text-sm focus:outline-none"
          />
        ) : (
          <div className="flex-1 min-w-0 text-sm font-medium truncate">{card.name}</div>
        )}
        {editing ? (
          <>
            <button onClick={commit} className="h-8 w-8 grid place-items-center rounded-full hover:bg-muted" aria-label="Salvar">
              <Check className="h-4 w-4 text-income" />
            </button>
            <button
              onClick={() => { setName(card.name); setEditing(false); }}
              className="h-8 w-8 grid place-items-center rounded-full hover:bg-muted" aria-label="Cancelar"
            >
              <X className="h-4 w-4 text-muted-foreground" />
            </button>
          </>
        ) : (
          <>
            <button
              onClick={() => onMove(card.id, -1)}
              disabled={first}
              className="h-8 w-8 grid place-items-center rounded-full hover:bg-muted disabled:opacity-25"
              aria-label="Mover para cima"
            >
              <ArrowUp className="h-3.5 w-3.5 text-muted-foreground" />
            </button>
            <button
              onClick={() => onMove(card.id, 1)}
              disabled={last}
              className="h-8 w-8 grid place-items-center rounded-full hover:bg-muted disabled:opacity-25"
              aria-label="Mover para baixo"
            >
              <ArrowDown className="h-3.5 w-3.5 text-muted-foreground" />
            </button>
            <button onClick={() => setEditing(true)} className="h-8 w-8 grid place-items-center rounded-full hover:bg-muted" aria-label="Renomear">
              <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
            </button>
            <button
              onClick={() => {
                if (confirm(`Excluir "${card.name}"? Todas as faturas lançadas serão removidas.`)) {
                  onDelete(card.id);
                }
              }}
              className="h-8 w-8 grid place-items-center rounded-full hover:bg-expense-soft" aria-label="Excluir"
            >
              <Trash2 className="h-3.5 w-3.5 text-expense" />
            </button>
          </>
        )}
      </div>
      <div className="flex items-center gap-2 pl-9">
        <span className="text-[11px] uppercase tracking-wider text-muted-foreground">Vencimento</span>
        <select
          value={card.dueDay ?? DEFAULT_DUE_DAY}
          onChange={(e) => onChangeDueDay(card.id, Number(e.target.value))}
          aria-label="Dia de vencimento"
          className="rounded-lg border bg-background px-2 py-1 text-sm tabular-nums"
        >
          {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
            <option key={d} value={d}>dia {d}</option>
          ))}
        </select>
      </div>
    </li>
  );
}
