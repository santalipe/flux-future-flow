import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/finance/AppShell";
import { StatCard } from "@/components/finance/StatCard";
import { TransactionSheet } from "@/components/finance/TransactionSheet";
import { useFinance } from "@/lib/finance/store";
import {
  accountBalances,
  alerts as alertList,
  brl,
  categoryBreakdown,
  currentDateParts,
  currentBalance,
  currentPatrimonio,
  formatShortDate,
  insights,
  monthNamesLong,
  projectMonths,
  upcomingTransactions,
} from "@/lib/finance/calc";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  ComposedChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowDownRight, ArrowUpRight, Bell, Pencil, TrendingUp } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Início · Ora" },
      { name: "description", content: "Sua visão geral: saldo, patrimônio e projeção até dezembro." },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const state = useFinance();
  const [greeting, setGreeting] = useState("Olá");
  useEffect(() => { setGreeting(saudacao()); }, []);
  const balance = currentBalance(state);
  const patrimonio = currentPatrimonio(state);
  const months = projectMonths(state);
  const ins = insights(state);
  const balances = accountBalances(state);
  const cat = categoryBreakdown(state).slice(0, 5);
  const upcoming = upcomingTransactions(state, 4);
  const alerts = alertList(state);

  const now = currentDateParts();
  const monthsLeft = 11 - now.month;
  const december = ins.december;
  const economy = december ? december.saldoFinal - balance : 0;
  const futureReceitas = months.filter((m) => m.month >= now.month).reduce((s, m) => s + m.receitas, 0);
  const futureDespesas = months.filter((m) => m.month >= now.month).reduce((s, m) => s + m.despesas, 0);

  const chartData = months.map((m) => ({
    name: m.label,
    saldo: Math.round(m.saldoFinal),
    receitas: Math.round(m.receitas),
    despesas: Math.round(m.despesas),
  }));

  // Cartões: fatura do próximo mês por cartão
  const cardCategories = state.categories.filter((c) => c.isCard);
  const nextMonthIdx = now.month + 1;
  const nextMonth = months.find((m) => m.month === nextMonthIdx);
  const nextMonthName = nextMonthIdx <= 11 ? monthNamesLong[nextMonthIdx] : null;
  const cardInvoices = cardCategories.map((c) => {
    const total = nextMonth
      ? nextMonth.transactions
          .filter((t) => t.type === "despesa" && t.categoryId === c.id)
          .reduce((s, t) => s + t.amount, 0)
      : 0;
    return { category: c, total };
  });
  const cardsTotal = cardInvoices.reduce((s, c) => s + c.total, 0);

  return (
    <AppShell subtitle="Visão geral" title={greeting}>
      {/* Hero saldo */}
      <div className="rounded-3xl bg-foreground text-background p-6 shadow-card">
        <div className="flex items-center justify-between">
          <div className="text-xs uppercase tracking-wider opacity-70">Saldo atual</div>
          <Link
            to="/contas"
            className="flex items-center gap-1 text-[11px] opacity-70 hover:opacity-100"
          >
            <Pencil className="h-3 w-3" /> editar
          </Link>
        </div>
        <div className="mt-1 text-4xl font-semibold tracking-tight tabular-nums">{brl(balance)}</div>
        <div className="mt-4 flex items-center justify-between text-xs">
          <div className="opacity-70">Patrimônio · {brl(patrimonio)}</div>
          <div className="flex items-center gap-1 opacity-90">
            <TrendingUp className="h-3.5 w-3.5" />
            {economy >= 0 ? "+" : ""}{brl(economy)} até dez
          </div>
        </div>
        <div className="mt-5 h-2 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-white/70"
            style={{ width: `${Math.round(((12 - monthsLeft) / 12) * 100)}%` }}
          />
        </div>
        <div className="mt-2 flex justify-between text-[11px] opacity-70">
          <span>{monthsLeft} meses até dezembro</span>
          <span>{monthNamesLong[now.month]}</span>
        </div>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 gap-3">
        <StatCard
          label="Saldo em dezembro"
          value={brl(december?.saldoFinal ?? 0)}
          tone="info"
          hint="Projeção do plano oficial"
        />
        <StatCard
          label="Economia prevista"
          value={brl(economy)}
          tone={economy >= 0 ? "income" : "expense"}
          hint={`${(ins.savingRate * 100).toFixed(0)}% de poupança`}
        />
        <StatCard
          label="Receitas futuras"
          value={brl(futureReceitas)}
          tone="income"
          icon={<ArrowUpRight className="h-4 w-4 text-income" />}
        />
        <StatCard
          label="Despesas futuras"
          value={brl(futureDespesas)}
          tone="expense"
          icon={<ArrowDownRight className="h-4 w-4 text-expense" />}
        />
      </div>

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
      <section className="rounded-3xl border bg-card p-5 shadow-soft">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">Evolução</div>
            <div className="text-base font-semibold">Saldo acumulado</div>
          </div>
        </div>
        <div className="h-44 mt-3 -mx-2">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 5, right: 8, left: 8, bottom: 0 }}>
              <defs>
                <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--info)" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="var(--info)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
              <Tooltip
                cursor={{ stroke: "var(--border)" }}
                contentStyle={{ borderRadius: 12, border: "1px solid var(--border)", fontSize: 12 }}
                formatter={(v: number) => brl(v)}
              />
              <Area type="monotone" dataKey="saldo" stroke="var(--info)" strokeWidth={2} fill="url(#g1)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Receitas x despesas */}
      <section className="rounded-3xl border bg-card p-5 shadow-soft">
        <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">Fluxo</div>
        <div className="text-base font-semibold">Receitas x Despesas</div>
        <div className="h-40 mt-3 -mx-2">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 5, right: 8, left: 8, bottom: 0 }}>
              <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
              <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid var(--border)", fontSize: 12 }} formatter={(v: number) => brl(v)} />
              <Bar dataKey="receitas" fill="var(--income)" radius={[6, 6, 0, 0]} />
              <Bar dataKey="despesas" fill="var(--expense)" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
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

      {/* Alertas */}
      {alerts.length > 0 && (
        <section className="rounded-3xl border bg-card p-5 shadow-soft space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Bell className="h-4 w-4" /> Alertas
          </div>
          {alerts.slice(0, 3).map((a, i) => (
            <div
              key={i}
              className={`rounded-2xl px-3 py-2 text-sm ${
                a.severity === "danger"
                  ? "bg-expense-soft text-expense"
                  : a.severity === "warn"
                    ? "bg-accent"
                    : "bg-info-soft text-info"
              }`}
            >
              <div className="font-medium">{a.title}</div>
              {a.detail && <div className="text-xs opacity-80">{a.detail}</div>}
            </div>
          ))}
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
                    {formatShortDate(t.date)} · {acc?.name}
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

function saudacao() {
  const h = new Date().getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}
