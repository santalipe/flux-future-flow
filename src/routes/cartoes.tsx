import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import {
  ArrowDown, ArrowUp, Check, ChevronDown, ChevronUp, Pencil, Plus, Settings2, Trash2, X, LineChart,
} from "lucide-react";
import { usePersistedState } from "@/lib/use-persisted-state";
import { AppShell } from "@/components/finance/AppShell";
import { FilterDock, FilterDockRow, HomeDockRow } from "@/components/finance/FilterDock";
import { QuickAddTrigger } from "@/components/finance/QuickAddFab";
import { scrollFieldIntoView } from "@/lib/use-keyboard-inset";
import { CardProgressBar, CardProgressCard, MANUAL_USED_LABEL } from "@/components/finance/CardProgressCard";
import { CardEntryEditSheet } from "@/components/finance/CardEntryEditSheet";
import { CardActionSheet, setCardUsedTotal } from "@/components/finance/CardActionSheet";


import { SwipeRow } from "@/components/finance/SwipeRow";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useFinance } from "@/lib/finance/store";
import {
  brl, centsToNumber, currentDateParts, daysInMonth, isoDate, maskCents,
  monthLabelRel, monthOfISO, numberToCents, onlyDigits, yearOfISO,
} from "@/lib/finance/calc";
import { useBrl, useBrlShort } from "@/lib/finance/money";
import { cardCategories, cardEntrySeries, cardMonthOptions, cardSummary, nextMonthKey, plannedInvoice } from "@/lib/finance/cards";
import { removeCardEntriesWithUndo } from "@/lib/finance/undo";
import { LandscapeFrame } from "@/components/finance/HomeAccountsList";
import { CardCategoryTrendChart } from "@/components/finance/CardCategoryTrendChart";
import { PurchasesCard } from "@/components/finance/PurchasesCard";
import { InvoiceMonthsList } from "@/components/finance/InvoiceMonthsList";
import type { CardEntry, Category } from "@/lib/finance/types";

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
          </div>
          </div>

          {(() => {
            const pc = cards[0];
            // O card de compras pertence só ao primeiro cartão: aparece em "Todas as Faturas"
            // e na aba dele, nunca nos demais cartões.
            const show = !!pc && (activeFilter === "all" || activeFilter === pc.id);
            return show ? <PurchasesCard card={pc} firstCardId={pc.id} month={month} /> : null;
          })()}

          <EntriesList
            entries={summary.entries}
            allEntries={state.cardEntries}
            categories={state.categories}
            cards={cards}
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
  entries, allEntries, categories, cards, showCard, cardName, onUpdate, onRemove,
}: {
  entries: CardEntry[];
  allEntries: CardEntry[];
  categories: Category[];
  cards: Category[];
  showCard: boolean;
  cardName: (id: string) => string;
  onUpdate: (entry: CardEntry, patch: Partial<CardEntry>, scope: "one" | "future" | "all") => void;
  onRemove: (entry: CardEntry, scope: "one" | "future" | "all") => void;
}) {

  const brl = useBrl();
  const brlShort = useBrlShort();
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
      key: string; title: string; color: string; planned: number; used: number; remaining: number; total: number; items: CardEntry[];
    }>();
    for (const e of listed) {
      const cat = e.categoryId ? categories.find((c) => c.id === e.categoryId) : undefined;
      const key = cat?.id ?? "uncategorized";
      const title = cat?.name ?? "Sem categoria";
      const g = map.get(key) ?? { key, title, color: cat?.color ?? "#94a3b8", planned: 0, used: 0, remaining: 0, total: 0, items: [] };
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
      // Ordem dos itens: primeiro alfabética; em caso de empate, previsto antes de já gasto.
      g.items.sort(
        (a, b) =>
          a.description.localeCompare(b.description, "pt-BR", { sensitivity: "base" }) ||
          (a.status === b.status ? 0 : a.status === "previsto" ? -1 : 1),
      );
    }
    // Planejadas primeiro, depois as sem planejamento (separadas por uma linha sutil).
    return list.sort((a, b) => Number(b.planned > 0) - Number(a.planned > 0) || b.total - a.total || a.title.localeCompare(b.title));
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
      <section className="rounded-3xl border bg-card shadow-soft overflow-hidden py-1">
        {groups.map((g, gi) => {
          const open = openGroups[g.key] ?? true;
          const divider = gi > 0 && g.planned <= 0 && groups[gi - 1].planned > 0;
          const pct = g.planned > 0 ? Math.min(100, Math.round((g.used / g.planned) * 100)) : (g.used > 0 ? 100 : 0);
          const color = invoiceStatusColor(g);
          return (
            <div key={g.key}>
              {divider && <div aria-hidden className="mx-4 my-1.5 h-px bg-border/70" />}
              <button
                type="button"
                onClick={() => setOpenGroups((p) => ({ ...p, [g.key]: !open }))}
                aria-expanded={open}
                className={`press group flex min-h-10 w-full items-center gap-2.5 px-3 py-1 text-left ${g.planned > 0 ? "" : "opacity-60"}`}
              >
                <span
                  data-neutral={color === "var(--foreground)" || undefined}
                  className="invoice-used-value inline-flex h-7 w-[92px] shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums text-foreground ring-1 ring-foreground/10"
                  style={{ "--invoice-color": color } as CSSProperties}
                >
                  <MoneyWithCents value={g.planned > 0 ? g.planned : g.used} brlFn={brl} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="flex items-baseline gap-1.5 leading-none">
                    <span className="break-words text-[11px] font-medium text-foreground/80">{g.title}</span>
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
              {(
                <ul className="mx-1 mb-2">
                  {g.items.map((e, i) => (
                    <li key={e.id} className="anim-row-in" style={{ animationDelay: `${Math.min(i, 10) * 35}ms` }}>
                      <EntryRow
                        key={e.id}
                        entry={e}
                        label={showCard ? cardName(e.cardId) : null}
                        onEdit={() => setEditing(e)}
                        onRemove={(scope) => onRemove(e, scope)}
                      />
                    </li>
                  ))}
                </ul>
              )}
              </div>
              </div>
            </div>
          );
        })}
      </section>
      <InvoiceInsights groups={groups} />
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

function EntryRow({
  entry, label, onEdit, onRemove,
}: {
  entry: CardEntry;
  label: string | null;
  onEdit: () => void;
  onRemove: (scope: "one" | "future" | "all") => void;
}) {
  const brl = useBrl();
  const previsto = entry.status === "previsto";
  return (
    <SwipeRow onSwipeLeft={onEdit}>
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
          <div className="break-words text-[13px] font-medium leading-tight text-foreground/90">{entry.description}</div>
          {(label || (!previsto && entry.createdAt)) && (
            <div className="flex min-w-0 items-baseline gap-1.5 whitespace-nowrap text-[11px] leading-tight text-muted-foreground">
              {label && <span className="truncate">{label}</span>}
              {!previsto && entry.createdAt && (
                <span className="shrink-0 text-[9.5px] tabular-nums text-muted-foreground/70">
                  {new Date(entry.createdAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(",", "")}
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
          <div className="min-w-0 flex-1 break-words text-sm font-medium">{card.name}</div>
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

type InsightGroup = { key: string; title: string; color: string; planned: number; used: number; remaining: number; total: number };

/** Resumo analítico da fatura: planejado × gasto × a gastar, com e sem planejamento, e estouros. */
function InvoiceInsights({ groups }: { groups: InsightGroup[] }) {
  const brl = useBrl();
  const [open, setOpen] = useState(false);
  const planned = groups.filter((g) => g.planned > 0);
  const unplanned = groups.filter((g) => g.planned <= 0);
  const sum = (l: InsightGroup[], f: (g: InsightGroup) => number) => l.reduce((s, g) => s + f(g), 0);
  const p = {
    planned: sum(planned, (g) => g.planned),
    used: sum(planned, (g) => g.used),
    remaining: sum(planned, (g) => g.remaining),
    over: sum(planned, (g) => Math.max(0, g.used - g.planned)),
  };
  const u = { used: sum(unplanned, (g) => g.used) };
  const forecast = sum(groups, (g) => g.total);
  const overs = planned.filter((g) => g.used > g.planned).sort((a, b) => (b.used - b.planned) - (a.used - a.planned));
  const near = planned.filter((g) => g.used <= g.planned && g.used / g.planned >= 0.8);
  const usedPct = p.planned > 0 ? Math.round((p.used / p.planned) * 100) : 0;
  if (groups.length === 0) return null;

  const Row = ({ label, value, tone }: { label: string; value: number; tone?: "bad" | "muted" }) => (
    <div className="flex h-8 items-center justify-between gap-3 text-sm">
      <span className="truncate text-muted-foreground">{label}</span>
      <span className={`tabular-nums ${tone === "bad" ? "text-destructive" : tone === "muted" ? "text-muted-foreground" : "font-medium"}`}>{brl(value)}</span>
    </div>
  );
  const Title = ({ children }: { children: ReactNode }) => (
    <p className="mb-0.5 mt-3 text-[11px] font-medium uppercase tracking-wider text-muted-foreground/80">{children}</p>
  );

  return (
    <section className="mt-3 rounded-3xl border bg-card shadow-soft overflow-hidden">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="press flex h-12 w-full items-center gap-3 px-4 text-left">
        <span className="flex-1 truncate text-sm font-medium">Resumo da fatura</span>
        {overs.length > 0 && (
          <span className="rounded-full bg-destructive/15 px-2 py-0.5 text-[11px] font-medium text-destructive">
            {overs.length} {overs.length === 1 ? "estouro" : "estouros"}
          </span>
        )}
        <span className="tabular-nums text-sm text-muted-foreground">{brl(forecast)}</span>
        <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="border-t px-4 pb-4">
          <Title>Visão geral</Title>
          <Row label="Previsão final da fatura" value={forecast} />
          <Row label="Já gasto" value={p.used + u.used} />
          <Row label="Ainda a gastar" value={p.remaining} />

          <Title>Com planejamento · {planned.length}</Title>
          <Row label="Planejado" value={p.planned} />
          <Row label={`Gasto (${usedPct}%)`} value={p.used} />
          <Row label="A gastar" value={p.remaining} />
          {p.over > 0 && <Row label="Acima do planejado" value={p.over} tone="bad" />}

          <Title>Sem planejamento · {unplanned.length}</Title>
          <Row label="Gasto" value={u.used} />

          {overs.length > 0 && (
            <>
              <Title>Estouros</Title>
              {overs.map((g) => (
                <div key={g.key} className="flex h-8 items-center gap-2 text-sm">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: invoiceStatusColor(g) }} />
                  <span className="min-w-0 flex-1 truncate">{g.title}</span>
                  <span className="tabular-nums text-xs text-muted-foreground">{Math.round((g.used / g.planned) * 100)}%</span>
                  <span className="tabular-nums text-destructive">+{brl(g.used - g.planned)}</span>
                </div>
              ))}
            </>
          )}
          {near.length > 0 && (
            <>
              <Title>Perto do limite</Title>
              {near.map((g) => (
                <div key={g.key} className="flex h-8 items-center gap-2 text-sm">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: invoiceStatusColor(g) }} />
                  <span className="min-w-0 flex-1 truncate">{g.title}</span>
                  <span className="tabular-nums text-xs text-muted-foreground">{Math.round((g.used / g.planned) * 100)}%</span>
                  <span className="tabular-nums text-muted-foreground">resta {brl(g.remaining)}</span>
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </section>
  );
}

/** Cor única por status: vermelho no estouro, laranja perto do limite (≥80%), padrão no resto. */
function invoiceStatusColor(g: { planned: number; used: number }): string {
  if (g.planned > 0 && g.used > g.planned) return "var(--expense)";
  if (g.planned > 0 && g.used / g.planned >= 0.8) return "var(--warning)";
  return "var(--foreground)";
}
