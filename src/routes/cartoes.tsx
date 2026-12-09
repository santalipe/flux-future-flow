import { InstallmentsCard } from "@/components/finance/InstallmentsCard";
import { SmoothDisclosure } from "@/components/ui/smooth-disclosure";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import {
  ArrowDown, ArrowUp, Check, ChevronDown, ChevronUp, CopyPlus, Pencil, Plus, Settings2, Target, Trash2, X, LineChart,
} from "lucide-react";
import { usePersistedState } from "@/lib/use-persisted-state";
import { AppShell } from "@/components/finance/AppShell";
import { FilterDock, FilterDockRow, HomeDockRow } from "@/components/finance/FilterDock";
import { QuickAddTrigger } from "@/components/finance/QuickAddFab";
import { scrollFieldIntoView } from "@/lib/use-keyboard-inset";
import { CardProgressBar, CardProgressCard } from "@/components/finance/CardProgressCard";
import { CardEntryEditSheet } from "@/components/finance/CardEntryEditSheet";
import { CardActionSheet, setCardUsedTotal } from "@/components/finance/CardActionSheet";


import { SwipeRow } from "@/components/finance/SwipeRow";
import { LongPressText } from "@/components/finance/LongPressText";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useFinance } from "@/lib/finance/store";
import {
  brl, centsToNumber, currentDateParts, daysInMonth, isoDate, maskCents,
  monthLabelRel, monthOfISO, numberToCents, onlyDigits, yearOfISO,
} from "@/lib/finance/calc";
import { useBrl } from "@/lib/finance/money";
import { cardCategories, cardEntrySeries, cardMonthOptions, cardSummary, nextMonthKey, plannedInvoice } from "@/lib/finance/cards";
import { removeCardEntriesWithUndo, undoCardEntryCreation } from "@/lib/finance/undo";
import { plannedCardEntryCopy } from "@/lib/finance/card-entry-clone";
import { toast } from "sonner";
import { LandscapeFrame } from "@/components/finance/HomeAccountsList";
import { CardCategoryTrendChart } from "@/components/finance/CardCategoryTrendChart";
import { PurchasesCard } from "@/components/finance/PurchasesCard";
import { InvoiceMonthsList } from "@/components/finance/InvoiceMonthsList";
import type { CardEntry, Category } from "@/lib/finance/types";
import { cardPlanningComposition, invoiceCategoryGroups, isCardBudget } from "@/lib/finance/card-planning";
import { cardEntryDateLabel } from "@/lib/finance/csv-import";

export const Route = createFileRoute("/cartoes")({
  validateSearch: (search: Record<string, unknown>): { action?: "usado" | "previsto"; month?: string; card?: string } => ({
    action: search.action === "usado" || search.action === "previsto"
      ? (search.action as "usado" | "previsto")
      : undefined,
    month: typeof search.month === "string" && /^\d{4}-\d{2}$/.test(search.month)
      ? search.month
      : undefined,
    card: typeof search.card === "string" && search.card ? search.card : undefined,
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
  const [trendOpen, setTrendOpen] = useState(false);
  const [action, setAction] = useState<"usado" | "gasto" | "previsto" | "orcamento" | null>(search.action ?? null);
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
  // Segunda linha da dock (filtros de fatura) começa oculta; o botão de seta alterna.
  const [row2Open, setRow2Open] = usePersistedState<boolean>(
    "ora.cardDockRow2Open",
    false,
    (v) => typeof v === "boolean",
  );
  const [editingInvoice, setEditingInvoice] = useState<{ cardId: string; name: string; monthKey: string } | null>(null);

  useEffect(() => {
    if (search.action) setAction(search.action);
  }, [search.action]);

  useEffect(() => {
    if (!search.month || !cardMonthOptions().some((item) => item.key === search.month)) return;
    setMonth(search.month);
    if (!search.card) setFilter("all");
  }, [search.month, search.card, setMonth]);

  // Vindo da home (?card=...): abre direto no cartão escolhido.
  useEffect(() => {
    if (!search.card) return;
    if (cards.some((c) => c.id === search.card)) setFilter(search.card);
  }, [search.card, cards]);

  const closeAction = () => {
    setAction(null);
    if (search.action) navigate({ to: "/cartoes", search: search.month ? { month: search.month } : {}, replace: true });
  };

  const activeFilter = filter !== "all" && !cards.some((c) => c.id === filter) ? "all" : filter;
  const summary = useMemo(() => cardSummary(state, month, activeFilter), [state, month, activeFilter]);
  const allMonthEntries = useMemo(() => {
    const ids = new Set(cards.map((c) => c.id));
    return state.cardEntries.filter((e) => e.month === month && ids.has(e.cardId));
  }, [state.cardEntries, month, cards]);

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


  return (
    <AppShell
      title="Cartões"
      subtitle="Faturas e simulação"
      action={
        <button
          type="button"
          onClick={() => setTrendOpen(true)}
          aria-label="Gráfico das categorias por mês"
          title="Gráfico das categorias por mês"
          className="press flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm hover:bg-primary/90"
        >
          <LineChart className="h-4 w-4" strokeWidth={2.4} />
        </button>
      }
    >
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
            onForecastClick={() => setAction("orcamento")}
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
            <SmoothDisclosure open={plannedOpen}>
              {(
              activeFilter === "all" ? (
                <InvoiceMonthsList month={month} onSelect={setMonth} />
              ) : (
                (() => {
                  const card = cards.find((c) => c.id === activeFilter);
                  if (!card) return null;
                  return (
                    <ul className="px-5 pb-5">
                      {months.map((m) => {
                        const total = plannedInvoice(state, card.id, m.key);
                        const selected = m.key === month;
                        return (
                          <li
                            key={m.key}
                            className={`-mx-3 flex items-center justify-between gap-3 rounded-xl px-3 py-1.5 transition-colors ${
                              selected ? "" : "text-foreground"
                            }`}
                            style={selected ? { background: `${card.color}1F` } : undefined}
                          >
                            <span
                              className={`flex min-w-0 items-center gap-2.5 text-[13px] capitalize text-foreground ${
                                selected ? "font-semibold" : ""
                              }`}
                            >
                              {selected && (
                                <span
                                  className="h-2 w-2 shrink-0 rounded-full"
                                  style={{ background: card.color }}
                                />
                              )}
                              <span className="min-w-0 truncate">{monthLabelRel(m.rel, year)}</span>
                            </span>
                            <span className="flex shrink-0 items-center gap-1.5">
                              <span
                                className={`w-28 text-right text-[13px] tabular-nums text-foreground ${
                                  selected ? "font-semibold" : ""
                                }`}
                              >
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
            </SmoothDisclosure>
          </div>
          </div>

          {(() => {
            const pc = activeFilter === "all" ? cards[0] : cards.find((c) => c.id === activeFilter);
            return pc && cards[0]
              ? <PurchasesCard key={pc.id} card={pc} firstCardId={cards[0].id} month={month} />
              : null;
          })()}

          <EntriesList
            month={month}
            entries={summary.entries}
            allMonthEntries={allMonthEntries}
            primaryCardId={cards[0]?.id}
            activeFilter={activeFilter}
            allEntries={state.cardEntries}
            categories={state.categories}
            cards={cards}
            cardName={(id) => cards.find((c) => c.id === id)?.name.replace("Cartão ", "") ?? ""}
            showCard={activeFilter === "all"}

            onUpdate={(e, patch, scope) => updateCardEntryScope(e.id, patch, scope)}
            onClonePlanned={(e) => {
              const copy = plannedCardEntryCopy(e);
              if (!copy) return;
              const id = state.addCardEntry(copy);
              if (!id) return;
              toast.success("Cópia prevista criada", { description: `Planejamento aumentado em ${brl(copy.amount)}` });
              undoCardEntryCreation(id, removeCardEntries);
            }}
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

      {trendOpen && (
        <LandscapeFrame onClose={() => setTrendOpen(false)}>
          <CardCategoryTrendChart />
        </LandscapeFrame>
      )}

      {/* filtros flutuantes — fixos na base da tela */}
      <FilterDock>
        <HomeDockRow
          fixedRight={
            <>
            <button
              type="button"
              onClick={() => setRow2Open((v) => !v)}
              aria-expanded={row2Open}
              aria-label={row2Open ? "Ocultar filtros das faturas" : "Mostrar filtros das faturas"}
              title={row2Open ? "Ocultar filtros das faturas" : "Mostrar filtros das faturas"}
              className="press grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:text-foreground"
            >
              <ChevronUp
                className={`h-4 w-4 transition-transform duration-300 ${row2Open ? "rotate-180" : ""}`}
                strokeWidth={2.4}
              />
            </button>
            </>
          }
        >
          <QuickAddTrigger
            dock
            extraActions={cards.length > 0 ? [{
              key: "orcamentos",
              icon: <Target className="h-4 w-4" />,
              label: "Orçamentos",
              tone: "text-info",
              onClick: () => setAction("orcamento"),
            }] : undefined}
          />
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
        </HomeDockRow>

        <div
          className="grid transition-[grid-template-rows,opacity] duration-300 ease-out"
          style={{ gridTemplateRows: row2Open ? "1fr" : "0fr", opacity: row2Open ? 1 : 0 }}
          aria-hidden={!row2Open}
          inert={!row2Open}
        >
          <div className="overflow-hidden">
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
          </div>
        </div>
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
/** Valor restante com os centavos em fonte menor (totais das categorias). */
function RemainingCents({ value }: { value: number }) {
  const brl = useBrl();
  const raw = brl(value);
  const comma = raw.lastIndexOf(",");
  const whole = comma === -1 ? raw : raw.slice(0, comma);
  const cents = comma === -1 ? "" : raw.slice(comma);
  return (
    <span className="shrink-0 text-sm font-bold tabular-nums text-foreground">
      {whole}
      {cents && <span className="text-[10px] font-semibold opacity-70">{cents}</span>}
    </span>
  );
}

/** Valor em reais com os centavos em fonte menor (para legendas pequenas). */
function MoneyWithCents({ value, brlFn }: { value: number; brlFn: (n: number) => string }) {
  const raw = brlFn(value);
  const comma = raw.lastIndexOf(",");
  const whole = comma === -1 ? raw : raw.slice(0, comma);
  const cents = comma === -1 ? "" : raw.slice(comma);
  return (
    <span className="tabular-nums">
      {whole}
      {cents && <span className="text-[8px] opacity-70">{cents}</span>}
    </span>
  );
}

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
  month, entries, allMonthEntries, primaryCardId, activeFilter, allEntries, categories, cards, showCard, cardName, onUpdate, onRemove, onClonePlanned,
}: {
  month: string;
  entries: CardEntry[];
  allMonthEntries: CardEntry[];
  primaryCardId?: string;
  activeFilter: string;
  allEntries: CardEntry[];
  categories: Category[];
  cards: Category[];
  showCard: boolean;
  cardName: (id: string) => string;
  onUpdate: (entry: CardEntry, patch: Partial<CardEntry>, scope: "one" | "future" | "all") => void;
  onRemove: (entry: CardEntry, scope: "one" | "future" | "all") => void;
  onClonePlanned: (entry: CardEntry) => void;
}) {

  const brl = useBrl();
  const finance = useFinance();
  const [editing, setEditing] = useState<CardEntry | null>(null);
  const [budgetCat, setBudgetCat] = useState<string | null>(null);
  const [openGroups, setOpenGroups] = usePersistedState<Record<string, boolean>>(
    "ora.cardEntryGroupsOpen",
    {},
    (v) => !!v && typeof v === "object",
  );
  const groups = useMemo(
    () => invoiceCategoryGroups({ allMonthEntries, categories, activeFilter, primaryCardId }),
    [allMonthEntries, categories, activeFilter, primaryCardId],
  );

  // Subtotal do bloco "sem planejamento": soma do já usado dessas categorias.
  const noPlan = groups.filter((g) => g.planned <= 0);
  const noPlanUsed = noPlan.reduce((s, g) => s + g.used, 0);

  if (groups.length === 0) {
    return (
      <>
      <div className="rounded-3xl border bg-card p-5 text-sm text-muted-foreground">
        Nenhum gasto lançado neste mês.
      </div>
      <InstallmentsCard entries={entries} categories={categories} month={month} onEdit={setEditing} />
      </>
    );
  }

  return (
    <>
      <section className="rounded-3xl border bg-card shadow-soft overflow-hidden py-1">
        {groups.map((g, gi) => {
          const open = openGroups[g.key] ?? true;
          const divider = gi > 0 && g.planned <= 0 && groups[gi - 1].planned > 0;
          const pct = g.planned > 0
            ? Math.min(100, Math.max(0, Math.round((g.consumed / g.planned) * 100)))
            : (g.used > 0 ? 100 : 0);
          const color = invoiceStatusColor(g);
          return (
            <div key={g.key}>
              {divider && (
                <>
                  <div aria-hidden className="mx-4 my-1.5 h-px bg-border/70" />
                  <div className="flex min-h-9 items-center gap-2.5 px-3 py-1">
                    <span className="inline-flex h-7 w-[92px] shrink-0 items-center justify-center text-sm font-semibold tabular-nums text-foreground/75">
                      <MoneyWithCents value={noPlanUsed} brlFn={brl} />
                    </span>
                    <span className="flex min-w-0 flex-1 items-baseline gap-1.5">
                      <span className="truncate text-[11px] font-medium text-muted-foreground">
                        sem planejamento
                      </span>
                      <span className="shrink-0 whitespace-nowrap text-[10px] tabular-nums text-muted-foreground">
                        já usado · {noPlan.length}
                      </span>
                    </span>
                  </div>
                </>
              )}
              <button
                type="button"
                onClick={() => setOpenGroups((p) => ({ ...p, [g.key]: !open }))}
                aria-expanded={open}
                className={`press group flex min-h-10 w-full items-center gap-2.5 px-3 py-1 text-left ${g.planned > 0 ? "" : "opacity-60"}`}
              >
                <span
                  role={g.key !== "uncategorized" && primaryCardId ? "button" : undefined}
                  tabIndex={g.key !== "uncategorized" && primaryCardId ? 0 : undefined}
                  aria-label={g.key !== "uncategorized" ? `Alterar orçamento de ${g.title}` : undefined}
                  onClick={(ev) => {
                    if (g.key === "uncategorized" || !primaryCardId) return;
                    ev.stopPropagation();
                    setBudgetCat(g.key);
                  }}
                  onKeyDown={(ev) => {
                    if (g.key === "uncategorized" || !primaryCardId) return;
                    if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); ev.stopPropagation(); setBudgetCat(g.key); }
                  }}
                  data-neutral={color === "var(--foreground)" || undefined}
                  className="invoice-used-value inline-flex h-7 w-[92px] shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums text-foreground ring-1 ring-foreground/10"
                  style={{ "--invoice-color": color } as CSSProperties}
                >
                  <MoneyWithCents value={g.planned > 0 ? g.planned : g.used} brlFn={brl} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="flex min-w-0 items-baseline gap-1.5 leading-none">
                    <LongPressText text={g.title} className="min-w-0 flex-1 text-[11px] font-medium text-foreground/80" />
                    <span className="shrink-0 whitespace-nowrap text-[10px] tabular-nums text-muted-foreground">
                      {pct}%{g.planned > 0 ? ` (${brl(g.used).replace(/^R\$\s?/, "")})` : ""}
                    </span>
                  </span>
                  <span aria-hidden className="relative block h-[2px] rounded-full bg-foreground/10">
                    <span
                      className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-500 ease-out"
                      style={{ width: `${pct}%`, background: color }}
                    />
                    {pct > 0 && (
                      <span
                        className="absolute top-1/2 h-[6px] w-[6px] -translate-x-1/2 -translate-y-1/2 rounded-full"
                        style={{ left: `${pct}%`, background: color }}
                      />
                    )}
                  </span>
                </span>
                <span className="shrink-0 text-right"><RemainingCents value={g.remaining} /></span>
              </button>
              <div className={`grid transition-[grid-template-rows,opacity] duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
              <div className="min-h-0 overflow-hidden" inert={!open || undefined}>
              {g.planned > 0 && (() => {
                const composition = cardPlanningComposition(g.items, categories);
                return (
                  <div className="px-4 pb-1 pt-0.5 text-[10px] leading-relaxed tabular-nums text-muted-foreground/60">
                    <div>orçamento · {brl(composition.budget)}</div>
                    <div>itens ainda não usados · {brl(composition.individual)}</div>
                  </div>
                );
              })()}
              {(
                <ul className="mx-1 mb-2">
                  {g.items.filter((e) => !isCardBudget(e, categories)).map((e, i) => (
                    <li key={e.id} className="anim-row-in" style={{ animationDelay: `${Math.min(i, 10) * 35}ms` }}>
                      <EntryRow
                        key={e.id}
                        entry={e}
                        label={showCard ? cardName(e.cardId) : null}
                        onEdit={() => setEditing(e)}
                        onRemove={(scope) => onRemove(e, scope)}
                        onClonePlanned={() => onClonePlanned(e)}
                      />
                    </li>
                  ))}
                  {g.otherUsed !== 0 && (
                    <li className="px-4 py-1 text-[11px] tabular-nums text-muted-foreground">
                      consumido em outros cartões · {brl(g.otherUsed)}
                    </li>
                  )}
                </ul>
              )}
              </div>
              </div>
            </div>
          );
        })}
      </section>
      <InstallmentsCard entries={entries} categories={categories} month={month} onEdit={setEditing} />
      <CategoryBudgetSheet
        categoryId={budgetCat}
        month={month}
        primaryCardId={primaryCardId}
        monthEntries={allMonthEntries}
        categories={categories}
        onClose={() => setBudgetCat(null)}
        onSave={(catId, amount) => {
          const budgets = allMonthEntries.filter((e) => e.categoryId === catId && isCardBudget(e, categories));
          const [first, ...rest] = budgets;
          if (first) {
            const others = rest.reduce((s, b) => s + b.amount, 0);
            finance.updateCardEntry(first.id, { amount: Math.max(0, Math.round((amount - others) * 100) / 100) });
          } else if (primaryCardId && amount > 0) {
            const cat = categories.find((c) => c.id === catId);
            finance.addCardEntry({
              cardId: primaryCardId, month, categoryId: catId, description: cat?.name ?? "Orçamento",
              amount, status: "previsto", plannedKind: "budget",
            });
          }
          toast.success("Orçamento atualizado");
          setBudgetCat(null);
        }}
      />
      <CardEntryEditSheet
        entry={editing}
        entries={allEntries}
        cards={cards}
        categories={categories.filter((c) => !c.isCard && (c.kind === "despesa" || c.kind === "both"))}
        onUpdate={onUpdate}
        onRemove={onRemove}
        onClose={() => setEditing(null)}
      />
    </>
  );
}

function CategoryBudgetSheet({
  categoryId, month, primaryCardId, monthEntries, categories, onClose, onSave,
}: {
  categoryId: string | null;
  month: string;
  primaryCardId?: string;
  monthEntries: CardEntry[];
  categories: Category[];
  onClose: () => void;
  onSave: (categoryId: string, amount: number) => void;
}) {
  const brl = useBrl();
  const [digits, setDigits] = useState("");
  const items = useMemo(
    () => (categoryId ? monthEntries.filter((e) => e.categoryId === categoryId && e.status === "previsto") : []),
    [categoryId, monthEntries],
  );
  const composition = cardPlanningComposition(items, categories);
  useEffect(() => {
    if (categoryId) setDigits(composition.budget > 0 ? String(numberToCents(composition.budget)) : "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryId]);
  const cat = categories.find((c) => c.id === categoryId);
  const amount = centsToNumber(digits);
  return (
    <Sheet open={!!categoryId && !!primaryCardId} onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent side="bottom" className="rounded-t-3xl">
        <SheetHeader>
          <SheetTitle>Orçamento · {cat?.name ?? ""}</SheetTitle>
        </SheetHeader>
        <p className="mt-1 text-[11px] capitalize text-muted-foreground">{monthLabelRel(month)}</p>
        <input
          inputMode="numeric"
          autoFocus
          value={digits ? maskCents(digits) : ""}
          onFocus={() => setDigits("")}
          onChange={(e) => setDigits(onlyDigits(e.target.value))}
          placeholder="Valor do orçamento (R$ 0,00)"
          className="mt-4 w-full rounded-2xl border bg-background px-4 py-3 text-lg tabular-nums outline-none focus:ring-2 focus:ring-ring"
        />
        <div className="mt-2 space-y-0.5 text-[10px] tabular-nums text-muted-foreground/70">
          <div>itens individuais previstos · {brl(composition.individual)}</div>
          <div>total planejado · {brl(amount + composition.individual)}</div>
        </div>
        <button
          type="button"
          disabled={!categoryId || (composition.budget <= 0 && amount <= 0)}
          onClick={() => categoryId && onSave(categoryId, amount)}
          className="press mt-4 w-full rounded-full bg-foreground px-4 py-2.5 text-sm font-medium text-background disabled:opacity-40"
        >
          {composition.budget > 0 ? "salvar orçamento" : "incluir orçamento"}
        </button>
      </SheetContent>
    </Sheet>
  );
}

function EntryRow({
  entry, label, onEdit, onRemove, onClonePlanned,
}: {
  entry: CardEntry;
  label: string | null;
  onEdit: () => void;
  onRemove: (scope: "one" | "future" | "all") => void;
  onClonePlanned: () => void;
}) {
  const brl = useBrl();
  const previsto = entry.status === "previsto";
  const dateLabel = previsto ? null : cardEntryDateLabel(entry);
  return (
    <SwipeRow onSwipeLeft={onEdit}
      {...(plannedCardEntryCopy(entry) ? { onSwipeRight: onClonePlanned } : {})}
      swipeRightIcon={<CopyPlus className="h-4 w-4" />} swipeRightLabel="Criar cópia prevista">
      <div className="flex min-h-10 items-center gap-2.5 px-3 py-1">
        <button
          type="button"
          onClick={() => onRemove("one")}
          aria-label={previsto ? "Excluir item planejado desta fatura" : "Excluir item já gasto desta fatura"}
          className={`press grid h-7 w-7 shrink-0 place-items-center rounded-full transition-colors ${
            previsto
              ? "border border-expense/15 bg-tint-expense text-expense hover:bg-expense-soft"
              : "border border-income/15 bg-tint-income text-income hover:bg-income-soft"
          }`}
        >
          {previsto ? <Trash2 className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
        </button>
        <button type="button" onClick={onEdit} className="min-w-0 flex-1 text-left">
          <LongPressText text={entry.description} className="block w-full text-[13px] font-medium leading-tight text-foreground/90" />
          {(label || dateLabel) && (
            <div className="flex min-w-0 items-baseline gap-1.5 whitespace-nowrap text-[11px] leading-tight text-muted-foreground">
              {label && <span className="truncate">{label}</span>}
              {dateLabel && (
                <span className="shrink-0 text-[9.5px] tabular-nums text-muted-foreground/70">
                  {dateLabel}
                </span>
              )}
            </div>
          )}
        </button>
        <button
          type="button"
          onClick={onEdit}
          className="w-[96px] shrink-0 pr-2.5 text-right"
          aria-label={previsto ? "Valor planejado" : "Valor já gasto"}
        >
          <span
            className={`block text-[14px] font-semibold tabular-nums ${
              previsto ? "text-foreground" : "text-muted-foreground"
            }`}
          >
            {brl(entry.amount)}
          </span>
          {previsto && <span aria-hidden className="mt-1 block h-0.5 w-full rounded-full bg-expense/20" />}
        </button>
      </div>
    </SwipeRow>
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
          <LongPressText text={card.name} className="min-w-0 flex-1 text-sm font-medium" />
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

/** Cor única por status: vermelho no estouro, laranja perto do limite (≥80%), padrão no resto. */
function invoiceStatusColor(g: { planned: number; consumed: number }): string {
  if (g.planned > 0 && g.consumed > g.planned) return "var(--expense)";
  if (g.planned > 0 && g.consumed / g.planned >= 0.8) return "var(--warning)";
  return "var(--foreground)";
}
