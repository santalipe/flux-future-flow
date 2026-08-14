import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/finance/AppShell";
import { StatCard } from "@/components/finance/StatCard";
import { TransactionSheet } from "@/components/finance/TransactionSheet";
import { useFinance } from "@/lib/finance/store";
import {
  accountBalances,
  brl,
  categoryBreakdown,
  currentDateParts,
  currentBalance,
  currentPatrimonio,
  insights,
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
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from "recharts";
import { ArrowDownRight, ArrowUpRight, Pencil } from "lucide-react";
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

  const now = currentDateParts();
  const monthsLeft = 11 - now.month;
  const december = ins.december;
  const economy = december ? december.saldoFinal - balance : 0;
  const futureReceitas = months.filter((m) => m.month >= now.month).reduce((s, m) => s + m.receitas, 0);
  const futureDespesas = months.filter((m) => m.month >= now.month).reduce((s, m) => s + m.despesas, 0);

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
      {/* Hero saldo — evolução em gráfico */}
      <section className="rounded-3xl bg-foreground text-background p-6 shadow-card">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-xs uppercase tracking-wider opacity-70">Saldo atual</div>
            <div className="mt-1 text-4xl font-semibold tracking-tight tabular-nums">{brl(balance)}</div>
          </div>
          <Link
            to="/contas"
            className="flex items-center gap-1 text-[11px] opacity-70 hover:opacity-100"
          >
            <Pencil className="h-3 w-3" /> editar
          </Link>
        </div>

        <div className="mt-5 h-44">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={months.map((m) => ({ label: m.label, saldo: m.saldoFinal }))}>
              <defs>
                <linearGradient id="balanceGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ffffff" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#ffffff" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="rgba(255,255,255,0.08)" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: "rgba(255,255,255,0.6)", fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                interval={0}
              />
              <YAxis
                tickFormatter={(v) => brlShort(v)}
                tick={{ fill: "rgba(255,255,255,0.6)", fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                width={44}
              />
              <Tooltip content={<BalanceTooltip />} cursor={{ stroke: "rgba(255,255,255,0.2)" }} />
              <ReferenceLine
                y={balance}
                stroke="rgba(255,255,255,0.35)"
                strokeDasharray="4 4"
              />
              <Area
                type="monotone"
                dataKey="saldo"
                stroke="#ffffff"
                strokeWidth={2.5}
                fill="url(#balanceGradient)"
                dot={{ r: 3, fill: "#ffffff", strokeWidth: 0 }}
                activeDot={{ r: 5, stroke: "#ffffff", strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-3 flex justify-between text-[11px] opacity-70">
          <span>Saldo inicial · {brl(months[0]?.saldoInicial ?? balance)}</span>
          <span>Final planejado · {brl(months[months.length - 1]?.saldoFinal ?? balance)}</span>
        </div>
      </section>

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
        <div className="mt-4 overflow-hidden rounded-2xl">
          <table className="w-full text-xs table-fixed">
            <thead className="bg-muted/50 text-[10px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-2 py-2 text-left font-medium w-12">Mês</th>
                <th className="px-1 py-2 text-right font-medium">Rec.</th>
                <th className="px-1 py-2 text-right font-medium">Desp.</th>
                <th className="px-1 py-2 text-right font-medium">Saldo</th>
                <th className="px-2 py-2 text-right font-medium">Acum.</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {months.map((m) => (
                <tr key={m.month} className="hover:bg-muted/30 transition-colors">
                  <td className="px-2 py-2 font-medium">{m.label}</td>
                  <td className="px-1 py-2 text-right tabular-nums text-income">{brlShort(m.receitas)}</td>
                  <td className="px-1 py-2 text-right tabular-nums text-expense">{brlShort(m.despesas)}</td>
                  <td className={`px-1 py-2 text-right tabular-nums font-medium ${m.saldoFinal - m.saldoInicial >= 0 ? "text-income" : "text-expense"}`}>
                    {brlShort(m.saldoFinal - m.saldoInicial)}
                  </td>
                  <td className="px-2 py-2 text-right tabular-nums font-semibold">{brlShort(m.saldoFinal)}</td>
                </tr>
              ))}
            </tbody>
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

function BalanceTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ value: number }>; label?: string }) {
  if (active && payload && payload.length) {
    return (
      <div className="rounded-xl border bg-background px-3 py-2 text-xs shadow-lg">
        <div className="font-medium text-foreground">{label}</div>
        <div className="mt-0.5 tabular-nums font-semibold text-foreground">{brl(payload[0].value)}</div>
      </div>
    );
  }
  return null;
}

function saudacao() {
  const h = new Date().getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}
