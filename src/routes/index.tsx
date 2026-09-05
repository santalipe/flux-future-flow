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
  agendaItems,
  agendaMonth,
  dayOfISO,
  currentMonthStartISO,
  dueUrgency,
} from "@/lib/finance/calc";
import type { DueUrgency, AgendaItem } from "@/lib/finance/calc";
import { useBrl, useBrlShort } from "@/lib/finance/money";
import { DueTag, urgencyRowClass } from "@/components/finance/DueTag";
import { toggleDoneWithUndo } from "@/lib/finance/undo";

import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { BalanceProjectionChart } from "@/components/finance/BalanceProjectionChart";
import { cardCategories, cardMonthOptions, cardSummary, nextMonthKey } from "@/lib/finance/cards";
import { usePersistedState } from "@/lib/use-persisted-state";
import { CardProgressCard } from "@/components/finance/CardProgressCard";
import { CardActionSheet } from "@/components/finance/CardActionSheet";
import { CalendarDays, Pencil, TrendingUp, TrendingDown, Trash2, ChevronDown, ChevronUp, AlertCircle, Clock, CreditCard } from "lucide-react";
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
      { name: "description", content: "Sua visão geral: saldo atual, faturas dos cartões e projeção do saldo até dezembro de 2027." },
      { property: "og:title", content: "Início · Ora" },
      { property: "og:description", content: "Saldo atual, faturas dos cartões e projeção do saldo até dezembro de 2027." },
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
  const [catMonth, setCatMonth] = usePersistedState<number | "all">(
    "ora.catMonth",
    now.month,
    (v) => v === "all" || (typeof v === "number" && v >= now.month && v <= horizonEndRel(now.year)),
  );
  const cat = useMemo(
    () => categoryBreakdown(state, catMonth === "all" ? null : catMonth).slice(0, 5),
    [state, catMonth],
  );
  const catTotal = useMemo(() => cat.reduce((s, c) => s + c.value, 0), [cat]);
  const catMonthOptions = useMemo(() => {
    const end = horizonEndRel(now.year);
    return Array.from({ length: Math.max(1, end - now.month + 1) }, (_, i) => now.month + i);
  }, [now.month, now.year]);
  const agendaAll = useMemo(() => agendaItems(state, Infinity), [state]);
  const upcoming = useMemo(() => agendaAll.filter((i) => i.kind === "transaction"), [agendaAll]);
  const cardAgendaTotal = useMemo(
    () => agendaAll.reduce((s, i) => (i.kind === "card" ? s + i.value.amount : s), 0),
    [agendaAll],
  );
  const cardAgendaCount = useMemo(() => agendaAll.filter((i) => i.kind === "card").length, [agendaAll]);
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
    for (const item of collapsedAgenda) {
      if (item.kind !== "transaction") continue;
      const t = item.value;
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
  const simMonthOptions = useMemo(() => cardMonthOptions(), []);
  const cardSim = useMemo(() => cardSummary(state, simMonth, "all"), [state, simMonth]);

  const cardCats = useMemo(() => cardCategories(state), [state]);
  const cardInvoices = useMemo(
    () => cardCats.map((card) => {
      const s = cardSummary(state, simMonth, card.id);
      return { card, value: s.planned > 0 ? s.planned : s.simulated, simulated: s.simulated };
    }),
    [cardCats, state, simMonth],
  );
  const simTotal = useMemo(() => cardInvoices.reduce((s, i) => s + i.value, 0), [cardInvoices]);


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
  const [chartCollapsed, setChartCollapsed] = usePersistedState<boolean>(
    "ora.chartCollapsed",
    false,
    (v) => typeof v === "boolean",
  );

  return (
    <AppShell subtitle="Visão geral" title={greeting}>
      {/* Hero saldo — evolução em gráfico */}
      <div
        className="relative block overflow-hidden rounded-3xl bg-hero text-hero-foreground p-6 shadow-card"
      >
        {/* brilho decorativo */}
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 -right-16 h-56 w-56 rounded-full opacity-20 blur-3xl"
          style={{ background: "var(--hero-accum)" }}
        />

        <div className="relative flex items-center justify-end gap-2">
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
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setChartCollapsed((v) => !v); }}
            aria-label={chartCollapsed ? "Expandir gráfico" : "Ocultar gráfico"}
            className="press inline-flex items-center justify-center rounded-full border border-current/20 p-1.5 text-[11px] opacity-70 hover:opacity-100"
          >
            {chartCollapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* Jornada: saldo acumulado + resultado do mês + faturas */}
        {!chartCollapsed && (
          <div className="relative mt-4">
            <BalanceProjectionChart data={chartData} goal={goal} />
          </div>
        )}

        <Link
          to="/evolucao"
          aria-label="Ver evolução do saldo mês a mês"
          className={`press relative grid grid-cols-[1.65fr_1fr] items-end gap-3 border-t border-current/15 pt-5 ${chartCollapsed ? "mt-3" : "mt-5"}`}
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

      </div>


      {/* Simulação das faturas — mês corrente, todos os cartões */}
      {cardCats.length > 0 && (
        <>
          <div className="rounded-3xl border bg-card shadow-soft overflow-hidden">
            <CardProgressCard
              summary={cardSim}
              monthLabel={monthNamesLong[Number(simMonth.slice(5, 7)) - 1]?.slice(0, 3).toLowerCase()}
              className="rounded-none border-0 bg-transparent shadow-none hover:bg-muted/30"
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
            <CardInvoicesPanel
              month={simMonth}
              onMonthChange={setSimMonth}
              baseYear={now.year}
              open={invoicesOpen}
              onToggle={() => setInvoicesOpen(!invoicesOpen)}
            />
          </div>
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
          {upcoming.length === 0 && cardAgendaCount === 0 && (
            <li className="px-5 text-sm text-muted-foreground py-3">Nada pendente neste mês.</li>
          )}
          {(() => {
            const renderItem = (item: AgendaItem) => {
              if (item.kind !== "transaction") return null;
              const t = item.value;
              const acc = state.accounts.find((a) => a.id === t.accountId);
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
                        <DueTag urgency={urgency} suffix={late ? `· ${monthLabelRel(mIdx, now.year)}` : undefined} />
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
                {cardAgendaCount > 0 && (
                  <li>
                    <button
                      onClick={() => navigate({ to: "/cartoes" })}
                      className="press flex w-full items-center gap-3 px-5 py-3 hover:bg-muted/30"
                    >
                      <div className="h-9 w-9 shrink-0 rounded-full grid place-items-center bg-muted text-muted-foreground">
                        <CreditCard className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1 text-left">
                        <div className="text-sm font-medium">Faturas dos cartões</div>
                        <div className="text-xs text-muted-foreground">
                          {cardAgendaCount} {cardAgendaCount === 1 ? "item" : "itens"} · toque para ver
                        </div>
                      </div>
                      <div className="text-sm font-semibold tabular-nums text-expense">−{brl(cardAgendaTotal)}</div>
                    </button>
                  </li>
                )}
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


      {/* Faturas dos cartões — mês sincronizado com a página de cartões */}
      {cardCats.length > 0 && (
        <Link
          to="/cartoes"
          aria-label="Ver simulação das faturas"
          className="press block rounded-3xl border bg-card p-5 shadow-soft hover:bg-muted/30"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">Cartões</div>
              <div className="text-base font-semibold capitalize">
                Faturas de {monthLabelRel(Number(simMonth.slice(0, 4)) * 0 + relMonthOfISO(`${simMonth}-01`, now.year), now.year, true)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-sm font-semibold tabular-nums text-expense">{brl(simTotal)}</div>
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">total previsto</div>
            </div>
          </div>

          <div className="mt-3 flex gap-2 overflow-x-auto -mx-5 px-5 no-scrollbar">
            {simMonthOptions.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); setSimMonth(m.key); }}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-medium capitalize transition-all ${
                  simMonth === m.key ? "bg-foreground text-background border-transparent" : "bg-muted/50 text-muted-foreground"
                }`}
              >
                {monthLabelRel(m.rel, now.year)}
              </button>
            ))}
          </div>

          <ul className="mt-3 space-y-2">
            {cardInvoices.map(({ card, value, simulated }) => (
              <li key={card.id} className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="h-8 w-8 rounded-full shrink-0" style={{ background: card.color }} />
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{card.name}</div>
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      simulado {brl(simulated)}
                    </div>
                  </div>
                </div>
                <span className="text-sm font-semibold tabular-nums">{brl(value)}</span>
              </li>
            ))}
          </ul>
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


function saudacao() {
  const h = new Date().getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}
