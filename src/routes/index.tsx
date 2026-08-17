import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/finance/AppShell";
import { TransactionSheet } from "@/components/finance/TransactionSheet";
import { useFinance } from "@/lib/finance/store";
import {
  accountBalances,
  brl,
  categoryBreakdown,
  currentDateParts,
  currentBalance,
  monthNamesLong,
  projectMonths,
  upcomingTransactions,
  brlShort,
  formatMonthYearKey,
} from "@/lib/finance/calc";
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Area,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { cardSummary, nextMonthKey } from "@/lib/finance/cards";
import { Pencil, TrendingUp, TrendingDown, Plus } from "lucide-react";
import { CardEntryForm } from "@/components/finance/CardEntryForm";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";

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
  const navigate = useNavigate();
  const [greeting, setGreeting] = useState("Olá");
  useEffect(() => { setGreeting(saudacao()); }, []);
  const balance = currentBalance(state);
  const months = useMemo(() => projectMonths(state), [state]);
  const balances = useMemo(() => accountBalances(state), [state]);
  const now = useMemo(() => currentDateParts(), []);
  const [catMonth, setCatMonth] = useState<number | "all">(now.month);
  const cat = useMemo(
    () => categoryBreakdown(state, catMonth === "all" ? null : catMonth).slice(0, 5),
    [state, catMonth],
  );
  const catTotal = useMemo(() => cat.reduce((s, c) => s + c.value, 0), [cat]);
  const catMonthOptions = useMemo(
    () => Array.from({ length: 12 - now.month }, (_, i) => now.month + i),
    [now.month],
  );
  const [cardEntryOpen, setCardEntryOpen] = useState(false);
  const upcoming = useMemo(() => upcomingTransactions(state, 4), [state]);

  // Simulação da fatura do mês atual, que é paga no mês seguinte (soma dos cartões)
  const simMonth = useMemo(() => nextMonthKey(), []);
  const cardSim = useMemo(() => cardSummary(state, simMonth, "all"), [state, simMonth]);

  // Cartões: fatura do próximo mês por cartão
  const { cardCategories, cardInvoices, cardsTotal, nextMonth, nextMonthName } = useMemo(() => {
    const cards = state.categories.filter((c) => c.isCard);
    const idx = currentDateParts().month + 1;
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
  }, [state.categories, months]);

  const finalBalance = months[months.length - 1]?.saldoFinal ?? balance;
  const delta = finalBalance - balance;
  const deltaPct = balance !== 0 ? (delta / Math.abs(balance)) * 100 : 0;
  const chartData = useMemo(() => months.map((m) => ({
    label: m.label,
    receitas: m.receitas,
    despesas: m.despesas,
    saldoMes: m.saldoFinal - m.saldoInicial,
    acumulado: m.saldoFinal,
  })), [months]);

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

        <div className="relative -mx-2 mt-4 h-60">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 6, right: 4, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="heroAccum" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--hero-accum)" stopOpacity={0.38} />
                  <stop offset="100%" stopColor="var(--hero-accum)" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="heroIncome" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--hero-income)" stopOpacity={0.95} />
                  <stop offset="100%" stopColor="var(--hero-income)" stopOpacity={0.35} />
                </linearGradient>
                <linearGradient id="heroExpense" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--hero-expense)" stopOpacity={0.95} />
                  <stop offset="100%" stopColor="var(--hero-expense)" stopOpacity={0.35} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="var(--hero-grid)" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: "var(--hero-axis)", fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                interval={0}
              />
              <YAxis
                yAxisId="fluxo"
                tickFormatter={compactBRL}
                tick={{ fill: "var(--hero-axis)", fontSize: 9 }}
                axisLine={false}
                tickLine={false}
                width={42}
              />
              <YAxis
                yAxisId="acum"
                orientation="right"
                tickFormatter={compactBRL}
                tick={{ fill: "var(--hero-axis)", fontSize: 9 }}
                axisLine={false}
                tickLine={false}
                width={42}
              />
              <Tooltip content={<BalanceTooltip />} cursor={{ fill: "var(--hero-grid)" }} />
              <Area
                yAxisId="acum"
                type="monotone"
                dataKey="acumulado"
                stroke="var(--hero-accum)"
                strokeWidth={2.5}
                fill="url(#heroAccum)"
                dot={false}
                activeDot={{ r: 4, stroke: "var(--hero-line)", strokeWidth: 2 }}
              />
              <Bar yAxisId="fluxo" dataKey="receitas" fill="url(#heroIncome)" radius={[4, 4, 0, 0]} barSize={9} />
              <Bar yAxisId="fluxo" dataKey="despesas" fill="url(#heroExpense)" radius={[4, 4, 0, 0]} barSize={9} />
              <Line
                yAxisId="fluxo"
                type="monotone"
                dataKey="saldoMes"
                stroke="var(--hero-line)"
                strokeWidth={2}
                strokeDasharray="4 3"
                dot={{ r: 2.5, fill: "var(--hero-line)", strokeWidth: 0 }}
                activeDot={{ r: 4.5, fill: "var(--hero-line)", strokeWidth: 0 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        <div className="relative mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[10px]">
          <LegendDot color="var(--hero-income)" label="Receitas" />
          <LegendDot color="var(--hero-expense)" label="Despesas" />
          <LegendDot color="var(--hero-line)" label="Saldo do mês" dashed />
          <LegendDot color="var(--hero-accum)" label="Saldo acumulado" />
        </div>

        <div className="relative mt-5 grid grid-cols-2 items-end gap-3 border-t border-current/15 pt-5">
          <div>
            <div className="text-[10px] uppercase tracking-[0.16em] opacity-60 whitespace-nowrap leading-none">Saldo inicial</div>
            <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums">{brlShort(balance)}</div>
            <div className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-current/20 bg-foreground/5 px-2 py-0.5 text-[10px] font-medium tabular-nums">
              {delta >= 0 ? <TrendingUp className="h-2.5 w-2.5" /> : <TrendingDown className="h-2.5 w-2.5" />}
              {delta >= 0 ? "+" : "−"}{brlShort(Math.abs(delta))}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-[0.16em] opacity-60 whitespace-nowrap leading-none">Saldo final</div>
            <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums">{brlShort(finalBalance)}</div>
            <div className="mt-1.5 inline-flex items-center justify-end gap-1 rounded-full border border-current/20 bg-foreground/5 px-2 py-0.5 text-[10px] font-medium tabular-nums">
              <span className="opacity-80">{delta >= 0 ? "+" : "−"}{Math.abs(deltaPct).toFixed(0)}% até dez.</span>
            </div>
          </div>
        </div>

      </Link>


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

      {/* Simulação das faturas — mês corrente, todos os cartões */}
      {cardCategories.length > 0 && (
        <Link
          to="/cartoes"
          aria-label="Abrir simulação das faturas dos cartões"
          className="press relative block rounded-3xl border bg-card p-5 pb-14 shadow-soft hover:bg-muted/30"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
                Simulação
              </div>
              <div className="text-base font-semibold">
                Faturas de {monthNamesLong[Number(simMonth.slice(5, 7)) - 1]?.toLowerCase() ?? "—"}
              </div>
            </div>
            <div className="text-right">
              <div className="text-sm font-semibold tabular-nums">{brl(cardSim.simulated)}</div>
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                de {brl(cardSim.planned)}
              </div>
            </div>
          </div>

          <div className="mt-3 -mx-2 h-28">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                layout="vertical"
                data={[
                  { name: "Definido", definido: cardSim.planned },
                  { name: "Simulado", usado: cardSim.used, previsto: cardSim.forecast },
                ]}
                margin={{ top: 4, right: 12, bottom: 0, left: 4 }}
                barSize={18}
              >
                <CartesianGrid horizontal={false} stroke="var(--border)" />
                <XAxis
                  type="number"
                  tickFormatter={compactBRL}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 9 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  width={62}
                />
                <Bar dataKey="definido" fill="var(--muted-foreground)" radius={[0, 6, 6, 0]} />
                <Bar dataKey="usado" stackId="sim" fill="var(--expense)" />
                <Bar dataKey="previsto" stackId="sim" fill="var(--expense)" fillOpacity={0.35} radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-muted-foreground">
            <LegendDot color="var(--expense)" label={`Já usado ${brlShort(cardSim.used)}`} />
            <LegendDot color="var(--expense)" label={`Previsto ${brlShort(cardSim.forecast)}`} dashed />
            <LegendDot color="var(--muted-foreground)" label={`Fatura ${brlShort(cardSim.planned)}`} />
          </div>

          <div className={`mt-3 text-sm font-semibold tabular-nums ${cardSim.remaining < 0 ? "text-expense" : "text-income"}`}>
            {cardSim.remaining < 0
              ? `${brl(Math.abs(cardSim.remaining))} acima do previsto`
              : `${brl(cardSim.remaining)} ainda cabem na fatura`}
          </div>

          <button
            type="button"
            aria-label="Lançar item na fatura"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setCardEntryOpen(true); }}
            className="press absolute bottom-4 right-4 grid h-12 w-12 place-items-center rounded-full bg-foreground text-background shadow-card"
          >
            <Plus className="h-5 w-5" />
          </button>
        </Link>
      )}

      <Dialog open={cardEntryOpen} onOpenChange={setCardEntryOpen}>
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle>
              Lançar na fatura de{" "}
              {monthNamesLong[Number(simMonth.slice(5, 7)) - 1]?.toLowerCase() ?? ""}
            </DialogTitle>
          </DialogHeader>
          {cardCategories.length > 0 && (
            <CardEntryForm
              cards={cardCategories.map((c) => ({ id: c.id, name: c.name }))}
              defaultCardId={cardCategories[0]!.id}
              month={simMonth}
              onAdd={(entries) => entries.forEach(state.addCardEntry)}
              onDone={() => setCardEntryOpen(false)}
            />
          )}
        </DialogContent>
      </Dialog>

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

      {/* Próximos lançamentos */}
      <Link
        to="/lancamentos"
        className="press block rounded-3xl border bg-card p-5 shadow-soft hover:bg-muted/30"
      >
        <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">Agenda</div>
        <div className="text-base font-semibold mb-2">Próximos lançamentos</div>
        <ul className="divide-y">
          {upcoming.length === 0 && (
            <li className="text-sm text-muted-foreground py-3">Sem lançamentos futuros.</li>
          )}
          {upcoming.map((t) => {
            const acc = state.accounts.find((a) => a.id === t.accountId);
            const cat = state.categories.find((c) => c.id === t.categoryId);
            const sign = t.type === "receita" ? "+" : t.type === "despesa" ? "−" : "";
            const tone = t.type === "receita" ? "text-income" : t.type === "despesa" ? "text-expense" : "text-foreground";
            return (
              <li key={t.id} className="flex items-center gap-3 py-3">
                <div className="h-9 w-9 rounded-full grid place-items-center text-xs font-semibold" style={{ background: (cat?.color ?? "#94a3b8") + "22", color: cat?.color ?? "#64748b" }}>
                  {(cat?.name ?? t.description).slice(0, 1)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium truncate">{t.description}</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {formatMonthYearKey(t.date.slice(0, 7))} · {acc?.name}
                  </div>
                </div>
                <div className={`text-sm font-semibold tabular-nums ${tone}`}>{sign}{brl(t.amount)}</div>
              </li>
            );
          })}
        </ul>
      </Link>

      {/* Contas */}
      <Link
        to="/contas"
        className="press block rounded-3xl border bg-card p-5 shadow-soft hover:bg-muted/30"
      >
        <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">Contas</div>
        <div className="text-base font-semibold mb-2">Maiores saldos</div>
        <ul className="space-y-2">
          {balances
            .slice()
            .sort((a, b) => b.balance - a.balance)
            .slice(0, 4)
            .map(({ account, balance }) => (
              <li key={account.id} className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="h-8 w-8 rounded-full" style={{ background: account.color }} />
                  <span className="text-sm font-medium">{account.name}</span>
                </div>
                <span className="text-sm font-semibold tabular-nums">{brl(balance)}</span>
              </li>
            ))}
        </ul>
      </Link>

      <TransactionSheet />
    </AppShell>
  );
}

function compactBRL(v: number) {
  const abs = Math.abs(v);
  if (abs >= 1000) return `${v < 0 ? "-" : ""}${(abs / 1000).toFixed(abs >= 10000 ? 0 : 1)}k`;
  return String(Math.round(v));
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

const tooltipLabels: Record<string, { name: string; color: string }> = {
  receitas: { name: "Receitas", color: "var(--hero-income)" },
  despesas: { name: "Despesas", color: "var(--hero-expense)" },
  saldoMes: { name: "Saldo do mês", color: "var(--muted-foreground)" },
  acumulado: { name: "Acumulado", color: "var(--hero-accum)" },
};

function BalanceTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ value: number; dataKey?: string | number }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-[160px] rounded-2xl border bg-background/95 px-3 py-2 text-xs shadow-lg backdrop-blur">
      <div className="font-semibold text-foreground">{label}</div>
      <div className="mt-1 space-y-1">
        {payload.map((p) => {
          const meta = tooltipLabels[String(p.dataKey)];
          if (!meta) return null;
          return (
            <div key={String(p.dataKey)} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <span className="h-2 w-2 rounded-full" style={{ background: meta.color }} />
                {meta.name}
              </span>
              <span className="tabular-nums font-medium text-foreground">{brl(p.value)}</span>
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
