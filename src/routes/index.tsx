import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/finance/AppShell";
import { useFinance } from "@/lib/finance/store";
import {
  categoryBreakdown,
  currentDateParts,
  horizonEndRel,
  monthLabelRel,
  relMonthOfISO,
  currentBalance,
  monthNamesLong,
  projectMonths,
  dayOfISO,
  currentMonthStartISO,
  dueUrgency,
  effectivePendingTransactions,
  monthsWithLaunches,
  splitRelMonth,
} from "@/lib/finance/calc";
import type { DueUrgency } from "@/lib/finance/calc";
import { useBrl, useBrlShort } from "@/lib/finance/money";
import { DueTag, urgencyRowClass } from "@/components/finance/DueTag";
import { toggleDoneWithUndo } from "@/lib/finance/undo";
import { TransactionDeleteButton } from "@/components/finance/TransactionDeleteAction";

import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { ChartFullscreen, HomeAccountsList, ManageAccountsButton } from "@/components/finance/HomeAccountsList";
import { cardCategories, cardSummary, currentMonthKey, isVirtualInvoice, monthKey, nextMonthKey } from "@/lib/finance/cards";
import { invoicePaceMonths } from "@/lib/finance/invoice-pace";
import { usePersistedState } from "@/lib/use-persisted-state";
import { CardProgressCard } from "@/components/finance/CardProgressCard";
import { CardActionSheet } from "@/components/finance/CardActionSheet";
import { CardInvoicesPanel } from "@/components/finance/CardInvoicesPanel";
import { CalendarDays, Pencil, TrendingUp, TrendingDown, ChevronDown, ChevronUp, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SmoothDisclosure } from "@/components/ui/smooth-disclosure";
import { SwipeRow } from "@/components/finance/SwipeRow";
import { LongPressText } from "@/components/finance/LongPressText";
import { DaySheet } from "@/components/finance/DaySheet";
import { TransactionSheet } from "@/components/finance/TransactionSheet";
import { ConsiderCard } from "@/components/finance/ConsiderCard";
import { TransfersButton } from "@/components/finance/TransfersSheet";
import { CashHistoryButton } from "@/components/finance/CashHistorySheet";
import type { Category, Transaction } from "@/lib/finance/types";
import { cardCategoryRows, type CardCatMode } from "@/lib/finance/card-category-rows";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Início · Ora" },
      { name: "description", content: "Sua visão geral: saldo atual, faturas dos cartões e projeção do saldo até dezembro de 2027." },
      { property: "og:title", content: "Início · Ora" },
      { property: "og:description", content: "Saldo atual, faturas dos cartões e projeção do saldo até dezembro de 2027." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const state = useFinance();
  const brl = useBrl();
  const brlShort = useBrlShort();
  const navigate = useNavigate();
  const [greeting, setGreeting] = useState("Olá");
  useEffect(() => { setGreeting(saudacao()); }, []);
  const balance = currentBalance(state);
  const months = useMemo(() => projectMonths(state), [state]);
  const now = useMemo(() => currentDateParts(), []);
  const [showPast] = usePersistedState("ora.showPast", false);
  // Mês vazio fica de fora: pendências no card de agenda.
  const pendingMonths = useMemo(() => monthsWithLaunches(state, "pending", now.year), [state, now.year]);
  // A trilha da Agenda ignora a chave de histórico: qualquer mês com pendência aparece.
  const agendaMonthOptions = useMemo(() => {
    const end = horizonEndRel(now.year);
    return Array.from({ length: Math.max(1, end + 1) }, (_, i) => i).filter(
      (m) => m === now.month || pendingMonths.has(m),
    );
  }, [now.year, now.month, pendingMonths]);
  // Card de categorias: espelha a visão salva na página (mês, à vista/cartão, usado/planejado).
  const [catMode, setCatMode] = usePersistedState<"vista" | "cartao">(
    "ora.catView",
    "vista",
    (v) => v === "vista" || v === "cartao",
  );
  const [catMonth] = usePersistedState<number | "all">(
    "ora.catMonth",
    now.month,
    (v) => v === "all" || (typeof v === "number" && v >= now.month && v <= horizonEndRel(now.year)),
  );
  const [catCardMode] = usePersistedState<CardCatMode>(
    "ora.catCardMode", "usado", (v) => v === "usado" || v === "planejado",
  );
  const [catCardFilter] = usePersistedState<string>("ora.catCardFilter", "all");
  const [catShowDone] = usePersistedState("ora.catShowDone", false);
  const cat = useMemo(() => {
    if (catMode === "vista") {
      return categoryBreakdown(state, catMonth === "all" ? null : catMonth, catShowDone).slice(0, 5);
    }
    const end = horizonEndRel(now.year);
    const rels = catMonth === "all" ? Array.from({ length: Math.max(1, end - now.month + 1) }, (_, i) => now.month + i) : [catMonth];
    const keys = rels.map((m) => { const p = splitRelMonth(now.year, m); return monthKey(p.year, p.month); });
    const cardId = state.categories.some((c) => c.id === catCardFilter) ? catCardFilter : "all";
    const { rows, unassigned } = cardCategoryRows(state, keys, catCardMode, cardId);
    const list = rows.filter((r) => r.value > 0).map((r) => ({ id: r.cat.id, value: r.value, category: r.cat as Category | undefined }));
    if (unassigned > 0) list.push({ id: "__none", value: unassigned, category: { id: "__none", name: "Sem categoria", kind: "despesa", color: "#94a3b8" } });
    return list.sort((a, b) => b.value - a.value).slice(0, 5);
  }, [state, now.month, now.year, catMode, catMonth, catCardMode, catCardFilter, catShowDone]);
  const catLabel = catMonth === "all" ? "Todos os meses" : monthLabelRel(catMonth, now.year, true);
  const monthStart = useMemo(() => currentMonthStartISO(), []);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [dayEditing, setDayEditing] = useState<Transaction | null>(null);
  const [agendaExpanded, setAgendaExpanded] = useState(false);
  const agendaScrollRef = useRef<number | null>(null);
  useLayoutEffect(() => {
    const scrollY = agendaScrollRef.current;
    if (scrollY === null) return;
    agendaScrollRef.current = null;
    // Restore before paint so browser anchoring cannot jump to the moving toggle.
    window.scrollTo({ top: scrollY, behavior: "instant" });
  }, [agendaExpanded]);
  // Mês escolhido na chave do card Agenda: lista só os não concluídos dele.
  const [agendaMonthRaw, setAgendaMonth] = usePersistedState<number>(
    "ora.agendaMonth",
    now.month,
    (v) => typeof v === "number" && v >= 0 && v <= horizonEndRel(now.year),
  );
  const agendaMonth = agendaMonthOptions.includes(agendaMonthRaw) ? agendaMonthRaw : now.month;
  const rawById = useMemo(
    () => new Map(state.transactions.map((t) => [t.id, t])),
    [state.transactions],
  );
  const agendaTxs = useMemo(
    () =>
      effectivePendingTransactions(state)
        .filter(
          (t) =>
            t.type !== "transferencia" &&
            !t.done &&
            relMonthOfISO(t.date, now.year) === agendaMonth,
        )
        .sort((a, b) => a.date.localeCompare(b.date)),
    [state, agendaMonth, now.year],
  );

  const visibleAgenda = useMemo(() => agendaTxs.slice(0, 4), [agendaTxs]);
  const collapsedAgenda = useMemo(() => agendaTxs.slice(4), [agendaTxs]);
  const hiddenUrgency = useMemo(() => {
    const order: DueUrgency[] = ["late", "today", "tomorrow"];
    let found: DueUrgency = null;
    for (const t of collapsedAgenda) {
      if (t.done) continue;
      const u = dueUrgency(t.date);
      if (u === "late") return "late";
      if (u && order.indexOf(u) > order.indexOf(found)) found = u;
    }
    return found;
  }, [collapsedAgenda]);

  // Simulação da fatura do mês atual, que é paga no mês seguinte (soma dos cartões)
  const [simMonth, setSimMonth] = usePersistedState<string>(
    "ora.cardMonth",
    nextMonthKey(),
    (v) => typeof v === "string" && invoicePaceMonths(currentMonthKey()).includes(v),
  );
  const cardSim = useMemo(() => cardSummary(state, simMonth, "all"), [state, simMonth]);

  const cardCats = useMemo(() => cardCategories(state), [state]);



  const finalBalance = months[months.length - 1]?.saldoFinal ?? balance;
  const delta = finalBalance - balance;
  const deltaPct = balance !== 0 ? (delta / Math.abs(balance)) * 100 : 0;
  const cardIds = useMemo(
    () => new Set(state.categories.filter((c) => c.isCard).map((c) => c.id)),
    [state.categories],
  );
  const [goal, setGoal] = usePersistedState<number>("ora.balanceGoal", 0, (v) => typeof v === "number" && Number.isFinite(v));
  const chartData = useMemo(() => {
    return months.map((m) => ({
      label: m.label,
      saldoMes: m.saldoFinal - m.saldoInicial,
      acumulado: m.saldoFinal,
      receitas: m.receitas,
      despesas: m.despesas,
      faturas: m.transactions
        .filter((t) => t.type === "despesa" && t.categoryId && cardIds.has(t.categoryId))
        .reduce((s, t) => s + t.amount, 0),
      // meta é constante: mesmo valor em todos os meses
      meta: goal > 0 ? goal : null,

      isCurrent: m.month === now.month,
    }));
  }, [months, cardIds, goal, now.month]);



  const [cardAction, setCardAction] = useState<"usado" | "previsto" | null>(null);
  const [invoicesOpen, setInvoicesOpen] = usePersistedState<boolean>(
    "ora.homeInvoicesOpen",
    false,
    (v) => typeof v === "boolean",
  );
  const [chartFull, setChartFull] = useState(false);
  const [chartCollapsed, setChartCollapsed] = usePersistedState<boolean>(
    "ora.chartCollapsed",
    true,
    (v) => typeof v === "boolean",
  );


  return (
    <AppShell subtitle="Visão geral" title={greeting}>


      {/* Simulação das faturas — mês corrente, todos os cartões */}
      {cardCats.length > 0 && (
        <>
          <div className="relative overflow-hidden rounded-3xl bg-hero text-hero-foreground shadow-card">
            <div
              aria-hidden
              className="pointer-events-none absolute -top-24 -right-16 h-56 w-56 rounded-full opacity-20 blur-3xl"
              style={{ background: "var(--hero-accum)" }}
            />
            <CardInvoicesPanel
              month={simMonth}
              onMonthChange={setSimMonth}
              baseYear={now.year}
              open={invoicesOpen}
              onToggle={() => setInvoicesOpen(!invoicesOpen)}
            >
            <CardProgressCard
              summary={cardSim}
              monthLabel={monthNamesLong[Number(simMonth.slice(5, 7)) - 1]?.slice(0, 3).toLowerCase()}
              className="relative rounded-none border-0 bg-transparent shadow-none hover:bg-transparent"
              onCardClick={() => navigate({ to: "/cartoes" })}
              onUsedClick={(e) => {
                e?.stopPropagation?.();
                setCardAction("usado");
              }}
              onForecastClick={(e) => {
                e?.stopPropagation?.();
                setCardAction("previsto");
              }}
            />
            </CardInvoicesPanel>
          </div>
          <CardActionSheet
            action={cardAction}
            month={simMonth}
            onClose={() => setCardAction(null)}
          />
        </>
      )}


      {/* Próximos lançamentos */}
      <div className="rounded-3xl border bg-card shadow-soft overflow-hidden">
        <div className="flex items-center gap-3 px-5 pt-4 pb-2">
          <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto no-scrollbar rail-fade-end">
            {agendaMonthOptions.map((m) => (
              <button
                key={m}
                onClick={() => setAgendaMonth(m)}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-medium capitalize transition-all ${
                  agendaMonth === m ? "bg-foreground text-background border-transparent" : "bg-muted/50 text-muted-foreground"
                }`}
              >
                {monthLabelRel(m, now.year)}
              </button>
            ))}
          </div>
          <Link
            to="/lancamentos"
            className="press shrink-0 rounded-xl px-1 py-1 text-right hover:bg-muted/30"
            aria-label="Abrir lançamentos"
          >
            <div className="text-xl font-semibold tabular-nums leading-none text-foreground">{now.day}</div>
            <div className="text-[10px] uppercase tracking-wide text-muted-foreground mt-1">
              {monthNamesLong[now.month]}
            </div>
          </Link>
        </div>

        <ul>
          {agendaTxs.length === 0 && (
            <li className="px-5 text-sm text-muted-foreground py-3">
              Nada pendente em {monthLabelRel(agendaMonth, now.year, true)}.
            </li>
          )}
          {(() => {
            const renderItem = (t: Transaction) => {
              const cat = state.categories.find((c) => c.id === t.categoryId);
              const sign = t.type === "receita" ? "+" : t.type === "despesa" ? "−" : "";
              const tone = t.type === "receita" ? "text-income" : t.type === "despesa" ? "text-expense" : "text-foreground";
              const late = t.date < monthStart;
              const mIdx = relMonthOfISO(t.date, now.year);
              const urgency = t.done ? null : dueUrgency(t.date);
              const raw = rawById.get(t.id) ?? t;
              const row = (
                <div className={`flex items-center gap-2.5 py-1.5 px-5 ${urgencyRowClass(urgency, { noFill: true })}`}>
                  <div
                    className="agenda-date-badge h-7 w-7 shrink-0 rounded-full grid place-items-center text-xs font-semibold tabular-nums"
                    style={{ "--agenda-color": cat?.color ?? "var(--muted-foreground)" } as CSSProperties}
                  >
                    {dayOfISO(t.date)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center min-w-0">
                      <LongPressText text={t.description} className="min-w-0 flex-1 text-sm font-medium" />
                      <DueTag urgency={urgency} suffix={late ? `· ${monthLabelRel(mIdx, now.year)}` : undefined} />
                    </div>
                  </div>
                  <div className={`text-sm font-semibold tabular-nums ${tone}`}>{sign}{brl(t.amount)}</div>
                </div>
              );
              if (isVirtualInvoice(t)) return <li key={t.id}>{row}</li>;
              return (
                <SwipeRow
                  key={t.id}
                  done={!!t.done}
                  onSwipeRight={() => toggleDoneWithUndo(raw, state.toggleTransactionDone)}
                  actions={
                    <>
                      <button
                        onClick={() => setDayEditing(raw)}
                        aria-label="Mudar o dia"
                        className="h-9 w-9 grid place-items-center rounded-full bg-muted"
                      >
                        <CalendarDays className="h-4 w-4 text-muted-foreground" />
                      </button>
                      <button
                        onClick={() => setEditing(raw)}
                        aria-label="Editar"
                        className="h-9 w-9 grid place-items-center rounded-full bg-muted"
                      >
                        <Pencil className="h-4 w-4 text-muted-foreground" />
                      </button>
                      <TransactionDeleteButton transaction={raw} />
                    </>
                  }
                >
                  {row}
                </SwipeRow>
              );
            };
            return (
              <>
                {visibleAgenda.map(renderItem)}
                {collapsedAgenda.length > 0 && <li>
                  <SmoothDisclosure open={agendaExpanded}>
                    <ul>{collapsedAgenda.map(renderItem)}</ul>
                  </SmoothDisclosure>
                </li>}
                {collapsedAgenda.length > 0 && (
                  <li className="px-5 py-2">
                    <Button
                      type="button"
                      variant="ghost"
                      aria-expanded={agendaExpanded}
                      onClick={() => {
                        agendaScrollRef.current = window.scrollY;
                        setAgendaExpanded((v) => !v);
                      }}
                      className="press mx-auto flex h-auto gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium text-muted-foreground/90 hover:bg-transparent hover:text-foreground [&_svg]:size-3.5"
                    >
                      <ChevronDown className={`transition-transform duration-300 motion-reduce:transition-none ${agendaExpanded ? "rotate-180" : ""}`} />
                      {agendaExpanded ? "Mostrar menos" : `+${collapsedAgenda.length} itens ocultos`}
                      {!agendaExpanded && hiddenUrgency && (
                        <span title={hiddenUrgency === "late" ? "Há itens atrasados" : hiddenUrgency === "today" ? "Há itens vencendo hoje" : "Há itens vencendo amanhã"} className={`h-1 w-1 rounded-full ${hiddenUrgency === "late" ? "bg-expense" : "bg-info"}`}>
                          <span className="sr-only">{hiddenUrgency === "late" ? "atrasado oculto" : hiddenUrgency === "today" ? "vence hoje" : "vence amanhã"}</span>
                        </span>
                      )}
                    </Button>
                  </li>
                )}
              </>
            );
          })()}
        </ul>
      </div>

      <DaySheet transaction={dayEditing} onClose={() => setDayEditing(null)} />
      {editing && (
        <TransactionSheet edit={editing} open onOpenChange={(o) => !o && setEditing(null)} />
      )}




      {/* Categorias */}
      <Link
        to="/categorias"
        aria-label="Ver detalhamento por categoria"
        className="press relative block overflow-hidden rounded-3xl bg-hero-raised p-5 text-hero-foreground shadow-card"
      >
        <div
          aria-hidden
          className="hero-blob pointer-events-none absolute -bottom-32 -left-24 h-64 w-64 rounded-full opacity-25 blur-3xl"
          style={{ background: "var(--hero-glow)" }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 -right-16 h-52 w-52 rounded-full opacity-15 blur-3xl"
          style={{ background: "var(--home-accent)" }}
        />

        <div className="relative flex items-center justify-between gap-3">
          <div className="text-[11px] font-medium uppercase tracking-[0.18em] opacity-60 capitalize">
            {catLabel}{catMode === "cartao" ? ` · ${catCardMode}` : ""}
          </div>
          <div className="flex rounded-full border border-current/15 bg-white/5 p-0.5" role="group" aria-label="Tipo de gasto">
            {(["vista", "cartao"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={catMode === mode}
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); setCatMode(mode); }}
                className={`press rounded-full px-3 py-1 text-[11px] font-medium transition-all ${
                  catMode === mode ? "bg-hero-foreground text-hero shadow-sm" : "opacity-70"
                }`}
              >
                {mode === "vista" ? "À vista" : "Cartão"}
              </button>
            ))}
          </div>
        </div>

        {cat.length === 0 ? (
          <div className="relative mt-6 mb-2 text-center text-sm opacity-70">
            Sem despesas {catMode === "cartao" ? "no cartão" : "à vista"} neste período.
          </div>
        ) : (
          <div className="relative mt-1 flex items-center gap-4">
            <div className="h-44 w-44 shrink-0 -my-2">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={cat}
                    dataKey="value"
                    innerRadius="62%"
                    outerRadius="96%"
                    paddingAngle={4}
                    cornerRadius={8}
                    stroke="none"
                    animationDuration={700}
                    animationEasing="ease-out"
                  >
                    {cat.map((c, i) => (
                      <Cell key={i} fill={c.category?.color ?? "#94a3b8"} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="flex-1 space-y-2 min-w-0">
              {cat.map((c) => (
                <li key={c.id} className="flex items-center gap-2 text-xs font-medium">
                  <span className="h-2 w-2 rounded-full shrink-0" style={{ background: c.category?.color }} />
                  <LongPressText text={c.category?.name ?? "Outros"} className="min-w-0 flex-1" />
                </li>
              ))}
            </ul>
          </div>
        )}
      </Link>

      {/* Projeção do saldo — último card: big numbers em cima, gráfico colapsável abaixo */}
      <div
        className="relative block overflow-hidden rounded-3xl border bg-card p-6 shadow-soft"
      >

        <div className="relative flex items-center justify-start gap-2">
          <Link
            to="/evolucao"
            aria-label="Abrir simulações de cenários"
            className="press inline-flex items-center justify-center rounded-full border border-current/20 p-1.5 opacity-70 hover:opacity-100"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </Link>
          <ManageAccountsButton />
          <TransfersButton />
          <CashHistoryButton />
          <button
            type="button"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setChartCollapsed((v) => !v); }}
            aria-label={chartCollapsed ? "Expandir gráfico" : "Ocultar gráfico"}
            className="press inline-flex items-center justify-center rounded-full border border-current/20 p-1.5 text-[11px] opacity-70 hover:opacity-100"
          >
            {chartCollapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setChartFull(true)}
          aria-label="Ver gráfico na horizontal"
          className="press relative grid w-full grid-cols-[1.65fr_1fr] items-end gap-3 pt-3 text-left"
        >
          <div>
            <div className="flex items-center gap-1.5">
              <div className="text-[9px] uppercase tracking-[0.12em] opacity-60 whitespace-nowrap leading-none">SALDO ATUAL</div>
            </div>
            <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums">{brlShort(balance)}</div>
            <div
              className="mt-1.5 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold tabular-nums"
              style={{
                color: delta >= 0 ? "var(--hero-income)" : "var(--hero-expense)",
                borderColor: delta >= 0 ? "color-mix(in oklab, var(--hero-income) 35%, transparent)" : "color-mix(in oklab, var(--hero-expense) 35%, transparent)",
                background: delta >= 0 ? "color-mix(in oklab, var(--hero-income) 12%, transparent)" : "color-mix(in oklab, var(--hero-expense) 12%, transparent)",
              }}
            >
              {delta >= 0 ? <TrendingUp className="h-2.5 w-2.5" /> : <TrendingDown className="h-2.5 w-2.5" />}
              {delta >= 0 ? "+" : "−"}{brlShort(Math.abs(delta))}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-[0.16em] opacity-60 whitespace-nowrap leading-none">SALDO PROJETADO</div>
            <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums">{brlShort(finalBalance)}</div>
            <div
              className="mt-1.5 inline-flex items-center justify-end gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold tabular-nums"
              style={{
                color: delta >= 0 ? "var(--hero-income)" : "var(--hero-expense)",
                borderColor: delta >= 0 ? "color-mix(in oklab, var(--hero-income) 35%, transparent)" : "color-mix(in oklab, var(--hero-expense) 35%, transparent)",
                background: delta >= 0 ? "color-mix(in oklab, var(--hero-income) 12%, transparent)" : "color-mix(in oklab, var(--hero-expense) 12%, transparent)",
              }}
            >
              <span>{delta >= 0 ? "+" : "−"}{Math.abs(deltaPct).toFixed(0)}% até dez.</span>
            </div>
          </div>
        </button>

        {/* contas ao expandir */}
        <SmoothDisclosure open={!chartCollapsed}>
          <div className="relative mt-4 border-t border-current/15 pt-1">
            <HomeAccountsList />
          </div>
        </SmoothDisclosure>
        {chartFull && (
          <ChartFullscreen data={chartData} goal={goal} onGoalChange={setGoal} onClose={() => setChartFull(false)} />
        )}
      </div>

      {/* Checklist discreto: colapsado por padrão */}
      <ConsiderCard />

    </AppShell>
  );
}


function saudacao() {
  const h = new Date().getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}
