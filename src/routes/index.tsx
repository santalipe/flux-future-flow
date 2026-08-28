import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/finance/AppShell";
import { useFinance } from "@/lib/finance/store";
import {
  categoryBreakdown,
  currentDateParts,
  currentBalance,
  monthNamesLong,
  projectMonths,
  agendaTransactions,
  agendaMonth,
  dayOfISO,
  currentMonthStartISO,
  dueUrgency,
} from "@/lib/finance/calc";
import type { DueUrgency } from "@/lib/finance/calc";
import { useBrl, useBrlShort, useCompactBrl } from "@/lib/finance/money";
import { DueTag, urgencyRowClass } from "@/components/finance/DueTag";
import { toggleDoneWithUndo } from "@/lib/finance/undo";

import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  ComposedChart,
  Area,
  Bar,
  LabelList,
  XAxis,
  YAxis,
  ReferenceLine,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { cardMonthOptions, cardSummary, nextMonthKey } from "@/lib/finance/cards";
import { usePersistedState } from "@/lib/use-persisted-state";
import { CardProgressCard } from "@/components/finance/CardProgressCard";
import { CardActionSheet } from "@/components/finance/CardActionSheet";
import { CalendarDays, Pencil, TrendingUp, TrendingDown, Trash2, ChevronDown, ChevronUp, AlertCircle, Clock } from "lucide-react";
import { SwipeRow } from "@/components/finance/SwipeRow";
import { DaySheet } from "@/components/finance/DaySheet";
import { TransactionSheet } from "@/components/finance/TransactionSheet";
import type { Transaction } from "@/lib/finance/types";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Início · Ora" },
      { name: "description", content: "Sua visão geral: saldo atual, faturas dos cartões e projeção do saldo até dezembro." },
      { property: "og:title", content: "Início · Ora" },
      { property: "og:description", content: "Saldo atual, faturas dos cartões e projeção do saldo até dezembro." },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const state = useFinance();
  const brl = useBrl();
  const brlShort = useBrlShort();
  const compactBrl = useCompactBrl();
  const navigate = useNavigate();
  const [greeting, setGreeting] = useState("Olá");
  useEffect(() => { setGreeting(saudacao()); }, []);
  const balance = currentBalance(state);
  const months = useMemo(() => projectMonths(state), [state]);
  const now = useMemo(() => currentDateParts(), []);
  const [catMonth, setCatMonth] = usePersistedState<number | "all">(
    "ora.catMonth",
    now.month,
    (v) => v === "all" || (typeof v === "number" && v >= now.month && v <= 11),
  );
  const cat = useMemo(
    () => categoryBreakdown(state, catMonth === "all" ? null : catMonth).slice(0, 5),
    [state, catMonth],
  );
  const catTotal = useMemo(() => cat.reduce((s, c) => s + c.value, 0), [cat]);
  const catMonthOptions = useMemo(
    () => Array.from({ length: 12 - now.month }, (_, i) => now.month + i),
    [now.month],
  );
  const upcoming = useMemo(() => agendaTransactions(state, 12), [state]);
  const monthStart = useMemo(() => currentMonthStartISO(), []);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [dayEditing, setDayEditing] = useState<Transaction | null>(null);
  const [agendaExpanded, setAgendaExpanded] = useState(false);
  const agendaCardRef = useRef<HTMLDivElement | null>(null);
  const agenda = useMemo(() => agendaMonth(), []);

  const visibleAgenda = useMemo(() => upcoming.slice(0, 4), [upcoming]);
  const collapsedAgenda = useMemo(() => upcoming.slice(4), [upcoming]);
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
  const [simMonth] = usePersistedState<string>(
    "ora.cardMonth",
    nextMonthKey(),
    (v) => typeof v === "string" && cardMonthOptions().some((m) => m.key === v),
  );
  const cardSim = useMemo(() => cardSummary(state, simMonth, "all"), [state, simMonth]);

  // Cartões: faturas por cartão, com mês selecionável e persistido
  const [invMonth, setInvMonth] = usePersistedState<number>(
    "ora.invMonth",
    Math.min(now.month + 1, 11),
    (v) => typeof v === "number" && v >= now.month && v <= 11,
  );
  const invMonthOptions = useMemo(
    () => Array.from({ length: 12 - now.month }, (_, i) => now.month + i),
    [now.month],
  );
  const { cardCategories, cardInvoices, cardsTotal, nextMonth, nextMonthName } = useMemo(() => {
    const cards = state.categories.filter((c) => c.isCard);
    const idx = invMonth;
    const target = months.find((m) => m.month === idx);
    const invoices = cards.map((c) => ({
      category: c,
      total: target
        ? target.transactions
            .filter((t) => t.type === "despesa" && t.categoryId === c.id)
            .reduce((s, t) => s + t.amount, 0)
        : 0,
    }));
    return {
      cardCategories: cards,
      cardInvoices: invoices,
      cardsTotal: invoices.reduce((s, c) => s + c.total, 0),
      nextMonth: target,
      nextMonthName: idx <= 11 ? monthNamesLong[idx] : null,
    };
  }, [state.categories, months, invMonth]);

  const finalBalance = months[months.length - 1]?.saldoFinal ?? balance;
  const delta = finalBalance - balance;
  const deltaPct = balance !== 0 ? (delta / Math.abs(balance)) * 100 : 0;
  const cardIds = useMemo(
    () => new Set(state.categories.filter((c) => c.isCard).map((c) => c.id)),
    [state.categories],
  );
  const [goal, setGoal] = usePersistedState<number>("ora.balanceGoal", 0, (v) => typeof v === "number" && Number.isFinite(v));
  const chartData = useMemo(() => {
    const n = months.length;
    return months.map((m, i) => ({
      label: m.label,
      saldoMes: m.saldoFinal - m.saldoInicial,
      acumulado: m.saldoFinal,
      receitas: m.receitas,
      despesas: m.despesas,
      faturas: m.transactions
        .filter((t) => t.type === "despesa" && t.categoryId && cardIds.has(t.categoryId))
        .reduce((s, t) => s + t.amount, 0),
      // trajetória necessária: do saldo atual até a meta no último mês
      meta: goal > 0
        ? (months[0]?.saldoInicial ?? 0) + ((goal - (months[0]?.saldoInicial ?? 0)) * (i + 1)) / Math.max(1, n)
        : null,
      isCurrent: m.month === now.month,
    }));
  }, [months, cardIds, goal, now.month]);


  const [goal, setGoal] = usePersistedState<number>("ora.balanceGoal", 0, (v) => typeof v === "number" && Number.isFinite(v));
  const [editingGoal, setEditingGoal] = useState(false);
  const [cardAction, setCardAction] = useState<"usado" | "previsto" | null>(null);

  return (
    <AppShell subtitle="Visão geral" title={greeting}>
      {/* Hero saldo — evolução em gráfico */}
      <Link
        to="/evolucao"
        aria-label="Ver evolução do saldo mês a mês"
        className="press relative block overflow-hidden rounded-3xl bg-hero text-hero-foreground p-6 shadow-card"
      >
        {/* brilho decorativo */}
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 -right-16 h-56 w-56 rounded-full opacity-20 blur-3xl"
          style={{ background: "var(--hero-accum)" }}
        />

        <div className="relative flex items-center justify-between">
          <div className="text-[10px] uppercase tracking-[0.18em] opacity-60">Projeção do saldo</div>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              void navigate({ to: "/contas" });
            }}
            className="press flex items-center gap-1 rounded-full border border-current/20 px-2.5 py-1 text-[11px] opacity-70 hover:opacity-100"
          >
            <Pencil className="h-3 w-3" /> editar
          </button>
        </div>

        {/* Saldo acumulado (área) */}
        <div className="relative -mx-2 mt-4 h-40">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 6, right: 4, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="heroAccum" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--hero-accum)" stopOpacity={0.38} />
                  <stop offset="100%" stopColor="var(--hero-accum)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="var(--hero-grid)" vertical={false} />
              <XAxis dataKey="label" hide />
              <Tooltip content={<BalanceTooltip />} cursor={{ fill: "var(--hero-grid)" }} position={{ y: -90 }} wrapperStyle={{ outline: "none" }} />
              {goal > 0 && (
                <ReferenceLine
                  y={goal}
                  stroke="var(--hero-line)"
                  strokeDasharray="6 4"
                  strokeWidth={1.5}
                  label={{ value: "meta", position: "center", fill: "var(--hero-line)", fontSize: 9, opacity: 0.9 }}
                />
              )}
              <Area
                type="monotone"
                dataKey="acumulado"
                stroke="var(--hero-accum)"
                strokeWidth={2.5}
                fill="url(#heroAccum)"
                dot={false}
                activeDot={{ r: 4, stroke: "var(--hero-line)", strokeWidth: 2 }}
              >
                <LabelList
                  dataKey="acumulado"
                  position="top"
                  offset={8}
                  formatter={(v: number) => compactBrl(v)}
                  style={{ fill: "var(--hero-accum)", fontSize: 9, fontWeight: 600, opacity: 0.85 }}
                />
              </Area>
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {/* Saldo do mês (barras +/−) + faturas na mesma linha, eixo direito */}
        <div className="relative -mx-2 mt-1 h-28">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 16, right: 12, bottom: 0, left: 12 }}>
              <XAxis
                dataKey="label"
                tick={{ fill: "var(--hero-axis)", fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                interval={0}
              />
              <YAxis hide domain={["auto", "auto"]} />
              <Tooltip content={<BalanceTooltip />} cursor={{ fill: "var(--hero-grid)" }} position={{ y: -90 }} wrapperStyle={{ outline: "none" }} />
              <ReferenceLine y={0} stroke="var(--hero-grid)" />
              <Bar dataKey="saldoMes" radius={[3, 3, 3, 3]} barSize={10} isAnimationActive={false}>
                {chartData.map((d, i) => (
                  <Cell key={i} fill={d.saldoMes >= 0 ? "var(--hero-line)" : "var(--hero-expense)"} fillOpacity={d.saldoMes >= 0 ? 0.9 : 0.75} />
                ))}
                <LabelList
                  dataKey="saldoMes"
                  position="top"
                  offset={5}
                  formatter={(v: number) => compactBrl(v)}
                  style={{ fill: "var(--hero-axis)", fontSize: 9, fontWeight: 600 }}
                />
              </Bar>
              {chartData.some((d) => d.faturas > 0) && (
                <Bar dataKey="faturas" radius={[3, 3, 3, 3]} barSize={10} fill="var(--hero-expense)" fillOpacity={0.35} isAnimationActive={false}>
                  <LabelList
                    dataKey="faturas"
                    position="top"
                    offset={5}
                    formatter={(v: number) => (v > 0 ? compactBrl(v) : "")}
                    style={{ fill: "var(--hero-expense)", fontSize: 8, fontWeight: 600, opacity: 0.9 }}
                  />
                </Bar>
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>


        <div className="relative mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[10px]">
          <LegendDot color="var(--hero-line)" label="Saldo do mês" />
          <LegendDot color="var(--hero-accum)" label="Saldo acumulado" />
          {chartData.some((d) => d.faturas > 0) && (
            <LegendDot color="var(--hero-expense)" label="Faturas cartão" />
          )}

          {goal > 0 && <LegendDot color="var(--hero-line)" label={`Meta ${brlShort(goal)}`} dashed />}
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
              className="press inline-flex items-center gap-1 rounded-full border border-current/20 px-2 py-0.5 opacity-70 hover:opacity-100"
            >
              <Pencil className="h-2.5 w-2.5" /> {goal > 0 ? "editar meta" : "definir meta"}
            </button>
          )}
        </div>

        <div className="relative mt-5 grid grid-cols-2 items-end gap-3 border-t border-current/15 pt-5">
          <div>
            <div className="text-[10px] uppercase tracking-[0.16em] opacity-60 whitespace-nowrap leading-none">SALDO ATUAL</div>
            <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums">{brlShort(balance)}</div>
            <div className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-current/20 bg-foreground/5 px-2 py-0.5 text-[10px] font-medium tabular-nums">
              {delta >= 0 ? <TrendingUp className="h-2.5 w-2.5" /> : <TrendingDown className="h-2.5 w-2.5" />}
              {delta >= 0 ? "+" : "−"}{brlShort(Math.abs(delta))}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-[0.16em] opacity-60 whitespace-nowrap leading-none">SALDO PROJETADO</div>
            <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums">{brlShort(finalBalance)}</div>
            <div className="mt-1.5 inline-flex items-center justify-end gap-1 rounded-full border border-current/20 bg-foreground/5 px-2 py-0.5 text-[10px] font-medium tabular-nums">
              <span className="opacity-80">{delta >= 0 ? "+" : "−"}{Math.abs(deltaPct).toFixed(0)}% até dez.</span>
            </div>
          </div>
        </div>

      </Link>

      {/* Simulação das faturas — mês corrente, todos os cartões */}
      {cardCategories.length > 0 && (
        <>
          <CardProgressCard
            summary={cardSim}
            monthLabel={monthNamesLong[Number(simMonth.slice(5, 7)) - 1]?.slice(0, 3).toLowerCase()}
            className="hover:bg-muted/30"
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
          <CardActionSheet
            action={cardAction}
            month={simMonth}
            onClose={() => setCardAction(null)}
          />
        </>
      )}

      {/* Próximos lançamentos */}
      <div ref={agendaCardRef} className="rounded-3xl border bg-card shadow-soft overflow-hidden">
        <Link to="/lancamentos" className="press block px-5 pt-5 pb-2 hover:bg-muted/30">
          <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">Agenda</div>
          <div className="text-base font-semibold">
            Em aberto até {monthNamesLong[agenda.month].toLowerCase()}
          </div>
        </Link>
        <ul className="divide-y">
          {upcoming.length === 0 && (
            <li className="px-5 text-sm text-muted-foreground py-3">Nada pendente neste mês.</li>
          )}
          {(() => {
            const renderItem = (t: Transaction) => {
              const acc = state.accounts.find((a) => a.id === t.accountId);
              const cat = state.categories.find((c) => c.id === t.categoryId);
              const sign = t.type === "receita" ? "+" : t.type === "despesa" ? "−" : "";
              const tone = t.type === "receita" ? "text-income" : t.type === "despesa" ? "text-expense" : "text-foreground";
              const late = t.date < monthStart;
              const mIdx = Number(t.date.slice(5, 7)) - 1;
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
                      <button
                        onClick={() => state.removeTransaction(t.id)}
                        aria-label="Excluir"
                        className="h-9 w-9 grid place-items-center rounded-full bg-expense-soft"
                      >
                        <Trash2 className="h-4 w-4 text-expense" />
                      </button>
                    </>
                  }
                >
                  <div className={`flex items-center gap-3 py-3 px-5 ${urgencyRowClass(urgency)}`}>
                    <div
                      className="h-9 w-9 shrink-0 rounded-full grid place-items-center text-sm font-semibold tabular-nums"
                      style={{ background: (cat?.color ?? "#94a3b8") + "22", color: cat?.color ?? "#64748b" }}
                    >
                      {dayOfISO(t.date)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center min-w-0">
                        <span className="text-sm font-medium truncate">{t.description}</span>
                        <DueTag urgency={urgency} suffix={late ? `· ${monthNamesLong[mIdx]?.slice(0, 3).toLowerCase()}` : undefined} />
                      </div>
                      <div className="text-xs text-muted-foreground truncate">
                        dia {dayOfISO(t.date)} · {acc?.name}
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
                    <button
                      onClick={() => {
                        const collapsing = agendaExpanded;
                        const y = window.scrollY;
                        setAgendaExpanded((v) => !v);
                        requestAnimationFrame(() => {
                          if (collapsing && agendaCardRef.current) {
                            const top = agendaCardRef.current.getBoundingClientRect().top + window.scrollY - 12;
                            window.scrollTo({ top, behavior: "instant" as ScrollBehavior });
                          } else {
                            window.scrollTo({ top: y, behavior: "instant" as ScrollBehavior });
                          }
                        });
                      }}
                      className="flex w-full items-center justify-between rounded-xl bg-muted/60 px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        {agendaExpanded ? "Mostrar menos" : `+${collapsedAgenda.length} itens ocultos`}
                        {!agendaExpanded && hiddenUrgency && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide ${
                              hiddenUrgency === "late"
                                ? "bg-expense-soft text-expense"
                                : hiddenUrgency === "today"
                                  ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                                  : "bg-muted text-muted-foreground"
                            }`}
                          >
                            {hiddenUrgency === "late" && <AlertCircle className="h-3 w-3" />}
                            {hiddenUrgency === "today" && <Clock className="h-3 w-3" />}
                            {hiddenUrgency === "tomorrow" && <Clock className="h-3 w-3" />}
                            {hiddenUrgency === "late" ? "atrasado oculto" : hiddenUrgency === "today" ? "vence hoje" : "vence amanhã"}
                          </span>
                        )}
                      </span>
                      {agendaExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </button>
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


      {/* Faturas dos cartões — próximo mês */}
      {cardCategories.length > 0 && (
        <Link
          to="/faturas"
          className="press block rounded-3xl border bg-card p-5 shadow-soft hover:bg-muted/30"
        >
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
                Cartões
              </div>
              <div className="text-base font-semibold">
                Faturas de {nextMonthName ? nextMonthName.toLowerCase() : "—"}
              </div>
            </div>
            <div className="text-sm font-semibold tabular-nums text-expense">
              {brl(cardsTotal)}
            </div>
          </div>
          <div className="mt-3 flex gap-2 overflow-x-auto -mx-5 px-5 no-scrollbar">
            {invMonthOptions.map((m) => (
              <button
                key={m}
                type="button"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); setInvMonth(m); }}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-medium capitalize transition-all ${
                  invMonth === m ? "bg-foreground text-background border-transparent" : "bg-muted/50 text-muted-foreground"
                }`}
              >
                {monthNamesLong[m].slice(0, 3).toLowerCase()}
              </button>
            ))}
          </div>
          <ul className="mt-3 space-y-2">
            {cardInvoices.map(({ category, total }) => (
              <li key={category.id} className="flex items-center justify-between">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="h-8 w-8 rounded-full shrink-0"
                    style={{ background: category.color }}
                  />
                  <span className="text-sm font-medium truncate">{category.name}</span>
                </div>
                <span className="text-sm font-semibold tabular-nums">{brl(total)}</span>
              </li>
            ))}
          </ul>
          {!nextMonth && (
            <div className="mt-3 text-xs text-muted-foreground">
              Sem projeção de fatura para o próximo mês.
            </div>
          )}
        </Link>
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
              {catMonth === "all" ? "todos os meses" : monthNamesLong[catMonth].toLowerCase()}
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
              {monthNamesLong[m].slice(0, 3).toLowerCase()}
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
                  <span className="tabular-nums text-muted-foreground">{brl(c.value)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-4 text-center text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
          toque para detalhar
        </div>
      </Link>

    </AppShell>
  );
}


function LegendDot({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 opacity-75">
      <span
        className="h-[3px] w-4 rounded-full"
        style={dashed
          ? { backgroundImage: `repeating-linear-gradient(90deg, ${color} 0 4px, transparent 4px 7px)` }
          : { background: color }}
      />
      {label}
    </span>
  );
}


const tooltipRows: Array<{ key: string; name: string; color: string }> = [
  { key: "receitas", name: "Receitas", color: "var(--hero-accum)" },
  { key: "despesas", name: "Despesas", color: "var(--hero-expense)" },
  { key: "faturas", name: "Faturas cartão", color: "var(--hero-expense)" },
  { key: "saldoMes", name: "Saldo do mês", color: "var(--hero-line)" },
  { key: "acumulado", name: "Acumulado", color: "var(--hero-accum)" },
];


function BalanceTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ payload?: Record<string, number> }>;
  label?: string;
}) {
  const brl = useBrl();
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return (
    <div className="min-w-[180px] rounded-2xl border bg-background/95 px-3 py-2 text-xs shadow-lg backdrop-blur">
      <div className="font-semibold text-foreground">{label}</div>
      <div className="mt-1 space-y-1">
        {tooltipRows.map((meta) => {
          const value = row[meta.key];
          if (typeof value !== "number") return null;
          const isLast = meta.key === "acumulado";
          return (
            <div
              key={meta.key}
              className={`flex items-center justify-between gap-3 ${isLast ? "border-t pt-1 mt-1" : ""}`}
            >
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <span className="h-2 w-2 rounded-full" style={{ background: meta.color }} />
                {meta.name}
              </span>
              <span className="tabular-nums font-medium text-foreground">
                {meta.key === "despesas" ? `−${brl(value)}` : brl(value)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function saudacao() {
  const h = new Date().getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}
