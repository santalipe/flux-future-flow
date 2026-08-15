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
  Area,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { Pencil, TrendingUp, TrendingDown } from "lucide-react";
import { Link } from "@tanstack/react-router";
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
  const [greeting, setGreeting] = useState("Olá");
  useEffect(() => { setGreeting(saudacao()); }, []);
  const balance = currentBalance(state);
  const months = useMemo(() => projectMonths(state), [state]);
  const balances = useMemo(() => accountBalances(state), [state]);
  const cat = useMemo(() => categoryBreakdown(state).slice(0, 5), [state]);
  const upcoming = useMemo(() => upcomingTransactions(state, 4), [state]);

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
  const totals = useMemo(() => months.reduce(
    (acc, m) => ({
      receitas: acc.receitas + m.receitas,
      despesas: acc.despesas + m.despesas,
      saldo: acc.saldo + (m.saldoFinal - m.saldoInicial),
    }),
    { receitas: 0, despesas: 0, saldo: 0 },
  ), [months]);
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
      <section className="relative overflow-hidden rounded-3xl bg-hero text-hero-foreground p-6 shadow-card">
        {/* brilho decorativo */}
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 -right-16 h-56 w-56 rounded-full opacity-20 blur-3xl"
          style={{ background: "var(--hero-accum)" }}
        />

        <div className="relative flex items-start justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-[0.18em] opacity-60">Saldo atual</div>
            <div className="mt-1 text-4xl font-semibold tracking-tight tabular-nums">{brl(balance)}</div>
            <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-current/20 bg-background/10 px-2.5 py-1 text-[11px] font-medium tabular-nums">
              {delta >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
              {delta >= 0 ? "+" : "−"}{brlShort(Math.abs(delta))}
              <span className="opacity-60">
                ({delta >= 0 ? "+" : "−"}{Math.abs(deltaPct).toFixed(0)}%) até dez.
              </span>
            </div>
          </div>
          <Link
            to="/contas"
            className="flex items-center gap-1 rounded-full border border-current/20 px-2.5 py-1 text-[11px] opacity-70 transition-opacity hover:opacity-100"
          >
            <Pencil className="h-3 w-3" /> editar
          </Link>
        </div>

        <div className="relative mt-5 h-56 -mx-2">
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

        <div className="relative mt-4 border-t border-current/15 pt-4 text-center">
          <div className="text-[10px] uppercase tracking-[0.18em] opacity-60">Saldo final planejado</div>
          <div className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">
            {brl(finalBalance)}
          </div>
        </div>
      </section>


      {/* Faturas dos cartões — próximo mês */}
      {cardCategories.length > 0 && (
        <section className="rounded-3xl border bg-card p-5 shadow-soft">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
                Cartões
              </div>
              <div className="text-base font-semibold">
                Faturas de {nextMonthName ? nextMonthName.toLowerCase() : "—"}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-sm font-semibold tabular-nums text-expense">
                {brl(cardsTotal)}
              </div>
              <Link
                to="/faturas"
                className="text-[11px] font-medium text-muted-foreground hover:text-foreground rounded-full border px-2.5 py-1"
              >
                ver mês a mês
              </Link>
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
        </section>
      )}

      {/* Evolução saldo */}
      <section className="rounded-3xl border bg-card p-4 shadow-soft">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">Evolução</div>
            <div className="text-base font-semibold">Saldo acumulado</div>
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Dez.</div>
            <div className="text-sm font-semibold tabular-nums">{brlShort(months[months.length - 1]?.saldoFinal ?? 0)}</div>
          </div>
        </div>
        <div className="mt-3 overflow-hidden rounded-2xl">
          <table className="w-full table-fixed text-[10.5px] leading-none">
            <thead className="text-[9px] uppercase text-muted-foreground">
              <tr>
                <th className="w-[14%] pb-1.5 text-left font-medium">Mês</th>
                <th className="w-[20%] pb-1.5 text-right font-medium">Rec.</th>
                <th className="w-[20%] pb-1.5 text-right font-medium">Desp.</th>
                <th className="w-[21%] pb-1.5 text-right font-medium">Saldo</th>
                <th className="w-[25%] pb-1.5 text-right font-medium">Acum.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {months.map((m) => (
                <tr key={m.month} className="transition-colors hover:bg-muted/25">
                  <td className="py-1.5 font-medium text-muted-foreground">{m.label}</td>
                  <td className="py-1.5 text-right tabular-nums text-income">{brlShort(m.receitas)}</td>
                  <td className="py-1.5 text-right tabular-nums text-expense">{brlShort(m.despesas)}</td>
                  <td className={`py-1.5 text-right tabular-nums ${m.saldoFinal - m.saldoInicial >= 0 ? "text-income" : "text-expense"}`}>
                    {brlShort(m.saldoFinal - m.saldoInicial)}
                  </td>
                  <td className="py-1.5 text-right font-semibold tabular-nums">{brlShort(m.saldoFinal)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="text-[10px] font-semibold uppercase">
              <tr>
                <td className="border-t pt-1.5 text-muted-foreground">Tot.</td>
                <td className="border-t pt-1.5 text-right tabular-nums text-income">{brlShort(totals.receitas)}</td>
                <td className="border-t pt-1.5 text-right tabular-nums text-expense">{brlShort(totals.despesas)}</td>
                <td className="border-t pt-1.5 text-right tabular-nums">{brlShort(totals.saldo)}</td>
                <td className="border-t pt-1.5 text-right tabular-nums">{brlShort(months[months.length - 1]?.saldoFinal ?? 0)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>


      {/* Categorias */}
      {cat.length > 0 && (
        <section className="rounded-3xl border bg-card p-5 shadow-soft">
          <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">Gastos</div>
          <div className="text-base font-semibold">Por categoria</div>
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
        </section>
      )}

      {/* Próximos lançamentos */}
      <section className="rounded-3xl border bg-card p-5 shadow-soft">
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
      </section>

      {/* Contas */}
      <section className="rounded-3xl border bg-card p-5 shadow-soft">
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
      </section>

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
