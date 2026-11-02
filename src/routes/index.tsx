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
  monthsWithLaunches,
} from "@/lib/finance/calc";
import type { DueUrgency } from "@/lib/finance/calc";
import { useBrl, useBrlShort } from "@/lib/finance/money";
import { DueTag, urgencyRowClass } from "@/components/finance/DueTag";
import { toggleDoneWithUndo } from "@/lib/finance/undo";
import { TransactionDeleteButton } from "@/components/finance/TransactionDeleteAction";

import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { ChartFullscreen, HomeAccountsList } from "@/components/finance/HomeAccountsList";
import { LineChart } from "lucide-react";
import { cardCategories, cardMonthOptions, cardSummary, nextMonthKey } from "@/lib/finance/cards";
import { usePersistedState } from "@/lib/use-persisted-state";
import { CardProgressCard } from "@/components/finance/CardProgressCard";
import { CardActionSheet } from "@/components/finance/CardActionSheet";
import { CardInvoicesPanel } from "@/components/finance/CardInvoicesPanel";
import { CalendarDays, Pencil, TrendingUp, TrendingDown, ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SwipeRow } from "@/components/finance/SwipeRow";
import { DaySheet } from "@/components/finance/DaySheet";
import { TransactionSheet } from "@/components/finance/TransactionSheet";
import type { Transaction } from "@/lib/finance/types";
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
  const firstMonth = showPast ? 0 : now.month;
  const allMonthOptions = useMemo(() => {
    const end = horizonEndRel(now.year);
    return Array.from({ length: Math.max(1, end - firstMonth + 1) }, (_, i) => firstMonth + i);
  }, [firstMonth, now.year]);
  // Mês vazio fica de fora: despesas no card de categorias, pendências no de agenda.
  const expenseMonths = useMemo(() => monthsWithLaunches(state, "expense", now.year), [state, now.year]);
  const pendingMonths = useMemo(() => monthsWithLaunches(state, "pending", now.year), [state, now.year]);
  const catMonthOptions = useMemo(
    () => allMonthOptions.filter((m) => m === now.month || expenseMonths.has(m)),
    [allMonthOptions, expenseMonths, now.month],
  );
  const agendaMonthOptions = useMemo(
    () => allMonthOptions.filter((m) => m === now.month || pendingMonths.has(m)),
    [allMonthOptions, pendingMonths, now.month],
  );
  const [catMonthRaw, setCatMonth] = usePersistedState<number | "all">(
    "ora.catMonth",
    now.month,
    (v) => v === "all" || (typeof v === "number" && v >= 0 && v <= horizonEndRel(now.year)),
  );
  const catMonth =
    catMonthRaw !== "all" && !catMonthOptions.includes(catMonthRaw) ? now.month : catMonthRaw;
  const cat = useMemo(
    () => categoryBreakdown(state, catMonth === "all" ? null : catMonth).slice(0, 5),
    [state, catMonth],
  );
  const catTotal = useMemo(() => cat.reduce((s, c) => s + c.value, 0), [cat]);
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
  const agendaTxs = useMemo(
    () =>
      state.transactions
        .filter(
          (t) =>
            t.type !== "transferencia" &&
            !t.done &&
            relMonthOfISO(t.date, now.year) === agendaMonth,
        )
        .sort((a, b) => a.date.localeCompare(b.date)),
    [state.transactions, agendaMonth, now.year],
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
    (v) => typeof v === "string" && cardMonthOptions().some((m) => m.key === v),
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



  const [editingGoal, setEditingGoal] = useState(false);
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
              return (
                <SwipeRow
                  key={t.id}
                  done={!!t.done}
                  onSwipeRight={() => toggleDoneWithUndo(t, state.toggleTransactionDone)}
                  actions={
                    <>
                      <button
                        onClick={() => setDayEditing(t)}
                        aria-label="Mudar o dia"
                        className="h-9 w-9 grid place-items-center rounded-full bg-muted"
                      >
                        <CalendarDays className="h-4 w-4 text-muted-foreground" />
                      </button>
                      <button
                        onClick={() => setEditing(t)}
                        aria-label="Editar"
                        className="h-9 w-9 grid place-items-center rounded-full bg-muted"
                      >
                        <Pencil className="h-4 w-4 text-muted-foreground" />
                      </button>
                      <TransactionDeleteButton transaction={t} />
                    </>
                  }
                >
                  <div className={`flex items-center gap-2.5 py-1.5 px-5 ${urgencyRowClass(urgency, { noFill: true })}`}>
                    <div
                      className="agenda-date-badge h-7 w-7 shrink-0 rounded-full grid place-items-center text-xs font-semibold tabular-nums"
                      style={{ "--agenda-color": cat?.color ?? "var(--muted-foreground)" } as CSSProperties}
                    >
                      {dayOfISO(t.date)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center min-w-0">
                        <span className="text-sm font-medium truncate">{t.description}</span>
                        <DueTag urgency={urgency} suffix={late ? `· ${monthLabelRel(mIdx, now.year)}` : undefined} />
                      </div>
                    </div>
                    <div className={`text-sm font-semibold tabular-nums ${tone}`}>{sign}{brl(t.amount)}</div>
                  </div>
                </SwipeRow>
              );
            };
            return (
              <>
                {visibleAgenda.map(renderItem)}
                {agendaExpanded && collapsedAgenda.map(renderItem)}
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
        className="press block rounded-3xl border bg-card p-5 shadow-soft hover:bg-muted/30"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">Gastos</div>
            <div className="text-base font-semibold">Por categoria</div>
          </div>
          <div className="text-right">
            <div className="text-sm font-semibold tabular-nums text-expense">{brl(catTotal)}</div>
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
              {catMonth === "all" ? "todos os meses" : monthLabelRel(catMonth, now.year, true)}
            </div>
          </div>
        </div>

        <div className="mt-3 flex gap-2 overflow-x-auto -mx-5 px-5 no-scrollbar">
          {catMonthOptions.map((m) => (
            <button
              key={m}
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); setCatMonth(m); }}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-medium capitalize transition-all ${
                catMonth === m ? "bg-foreground text-background border-transparent" : "bg-muted/50 text-muted-foreground"
              }`}
            >
              {monthLabelRel(m, now.year)}
            </button>
          ))}
          <button
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setCatMonth("all"); }}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-medium transition-all ${
              catMonth === "all" ? "bg-foreground text-background border-transparent" : "bg-muted/50 text-muted-foreground"
            }`}
          >
            todos
          </button>
        </div>

        {cat.length === 0 ? (
          <div className="mt-4 text-sm text-muted-foreground">Sem despesas neste período.</div>
        ) : (
          <div className="mt-3 flex items-center gap-4">
            <div className="h-28 w-28 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={cat} dataKey="value" innerRadius={30} outerRadius={54} paddingAngle={2} stroke="none">
                    {cat.map((c, i) => (
                      <Cell key={i} fill={c.category?.color ?? "#94a3b8"} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="flex-1 space-y-1.5 min-w-0">
              {cat.map((c) => (
                <li key={c.id} className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: c.category?.color }} />
                    <span className="truncate">{c.category?.name ?? "Outros"}</span>
                  </div>
                  <span className="tabular-nums text-xs text-muted-foreground">{brl(c.value)}</span>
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
          {editingGoal ? (
            <input
              autoFocus
              type="tel"
              inputMode="numeric"
              defaultValue={goal > 0 ? String(Math.round(goal)) : ""}
              placeholder="Meta em R$"
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
              onBlur={(e) => {
                const v = Number(e.target.value.replace(/\D/g, ""));
                setGoal(Number.isFinite(v) ? v : 0);
                setEditingGoal(false);
              }}
              onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
              className="h-6 w-24 rounded-full border border-current/20 bg-transparent px-2 text-[10px] outline-none tabular-nums"
            />
          ) : (
            <button
              type="button"
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); setEditingGoal(true); }}
              className="press inline-flex items-center gap-1 rounded-full border border-current/20 px-2 py-0.5 text-[11px] opacity-70 hover:opacity-100"
            >
              <Pencil className="h-2.5 w-2.5" /> {goal > 0 ? "editar meta" : "definir meta"}
            </button>
          )}
          <button
            type="button"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setChartFull(true); }}
            aria-label="Ver gráfico na horizontal"
            className="press inline-flex items-center justify-center rounded-full border border-current/20 p-1.5 opacity-70 hover:opacity-100"
          >
            <LineChart className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setChartCollapsed((v) => !v); }}
            aria-label={chartCollapsed ? "Expandir gráfico" : "Ocultar gráfico"}
            className="press inline-flex items-center justify-center rounded-full border border-current/20 p-1.5 text-[11px] opacity-70 hover:opacity-100"
          >
            {chartCollapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>
        </div>

        <Link
          to="/evolucao"
          aria-label="Ver evolução do saldo mês a mês"
          className="press relative grid grid-cols-[1.65fr_1fr] items-end gap-3 pt-3"
        >
          <div>
            <div className="flex items-center gap-1.5">
              <div className="text-[9px] uppercase tracking-[0.12em] opacity-60 whitespace-nowrap leading-none">SALDO ATUAL</div>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  void navigate({ to: "/contas" });
                }}
                className="press flex w-fit shrink-0 items-center gap-1 rounded-full border border-current/20 px-1.5 py-0.5 text-[8px] opacity-70 hover:opacity-100 whitespace-nowrap"
              >
                <Pencil className="h-2 w-2 shrink-0" /> editar
              </button>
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
        </Link>

        {/* contas ao expandir */}
        {!chartCollapsed && (
          <div className="relative mt-4 border-t border-current/15 pt-1">
            <HomeAccountsList />
          </div>
        )}
        {chartFull && (
          <ChartFullscreen data={chartData} goal={goal} onClose={() => setChartFull(false)} />
        )}
      </div>

    </AppShell>
  );
}


function saudacao() {
  const h = new Date().getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}
