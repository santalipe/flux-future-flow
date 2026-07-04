import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AppShell } from "@/components/finance/AppShell";
import { TransactionSheet } from "@/components/finance/TransactionSheet";
import { useFinance } from "@/lib/finance/store";
import { brl, monthNamesLong, projectMonths } from "@/lib/finance/calc";
import { ChevronDown, ChevronUp } from "lucide-react";

export const Route = createFileRoute("/planejamento")({
  head: () => ({
    meta: [
      { title: "Planejamento · Ora" },
      { name: "description", content: "Timeline mensal com saldo inicial, receitas, despesas e projeção." },
    ],
  }),
  component: Planejamento,
});

function Planejamento() {
  const state = useFinance();
  const months = projectMonths(state);
  const now = new Date();
  const [open, setOpen] = useState<number | null>(now.getMonth());
  const max = Math.max(...months.map((m) => Math.max(m.receitas, m.despesas)));

  return (
    <AppShell subtitle="Planejamento" title={`${now.getFullYear()}`}>
      <div className="space-y-3">
        {months.map((m) => {
          const positive = m.net >= 0;
          const isOpen = open === m.month;
          const isCurrent = m.month === now.getMonth();
          return (
            <div
              key={m.month}
              className={`rounded-3xl border bg-card shadow-soft overflow-hidden transition-all ${
                isCurrent ? "ring-1 ring-foreground/10" : ""
              }`}
            >
              <button
                onClick={() => setOpen(isOpen ? null : m.month)}
                className="w-full text-left p-5"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
                      {isCurrent ? "Mês atual" : ""}
                    </div>
                    <div className="text-lg font-semibold">{monthNamesLong[m.month]}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-muted-foreground">Saldo final</div>
                    <div className={`text-lg font-semibold tabular-nums ${positive ? "text-foreground" : "text-expense"}`}>
                      {brl(m.saldoFinal)}
                    </div>
                  </div>
                </div>
                <div className="mt-4 flex items-center gap-1.5 h-2">
                  <div className="h-full rounded-full bg-income" style={{ width: `${(m.receitas / (max || 1)) * 60}%` }} />
                  <div className="h-full rounded-full bg-expense" style={{ width: `${(m.despesas / (max || 1)) * 60}%` }} />
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                  <Cell label="Receitas" value={brl(m.receitas)} tone="text-income" />
                  <Cell label="Despesas" value={brl(m.despesas)} tone="text-expense" />
                  <Cell label="Investido" value={brl(m.investimentos)} tone="text-investment" />
                </div>
                <div className="mt-3 flex items-center justify-center text-xs text-muted-foreground">
                  {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </div>
              </button>
              {isOpen && (
                <div className="border-t bg-surface/60 px-4 py-3">
                  <div className="grid grid-cols-2 gap-2 text-xs pb-3">
                    <Row label="Saldo inicial" value={brl(m.saldoInicial)} />
                    <Row label="Saldo final" value={brl(m.saldoFinal)} strong />
                    <Row label="Fluxo líquido" value={brl(m.net)} />
                    <Row label="Patrimônio" value={brl(m.patrimonio)} />
                  </div>
                  <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium mb-1">Lançamentos</div>
                  {m.transactions.length === 0 && (
                    <div className="text-sm text-muted-foreground py-3">Sem lançamentos neste mês.</div>
                  )}
                  <ul className="divide-y">
                    {m.transactions.map((t) => {
                      const acc = state.accounts.find((a) => a.id === t.accountId);
                      const cat = state.categories.find((c) => c.id === t.categoryId);
                      const sign = t.type === "receita" ? "+" : t.type === "despesa" ? "−" : "";
                      const tone = t.type === "receita" ? "text-income" : t.type === "despesa" ? "text-expense" : "text-foreground";
                      return (
                        <li key={t.id} className="flex items-center gap-3 py-2.5">
                          <div className="h-8 w-8 rounded-full grid place-items-center text-xs font-semibold shrink-0" style={{ background: (cat?.color ?? "#94a3b8") + "22", color: cat?.color ?? "#64748b" }}>
                            {(cat?.name ?? t.description).slice(0, 1)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-medium truncate">{t.description}</div>
                            <div className="text-xs text-muted-foreground truncate">
                              {new Date(t.date).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })} · {acc?.name}
                            </div>
                          </div>
                          <div className={`text-sm font-semibold tabular-nums ${tone}`}>{sign}{brl(t.amount)}</div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <TransactionSheet />
    </AppShell>
  );
}

function Cell({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="rounded-xl bg-muted/60 px-2.5 py-2">
      <div className="text-[10px] uppercase text-muted-foreground font-medium tracking-wider">{label}</div>
      <div className={`text-xs font-semibold tabular-nums ${tone}`}>{value}</div>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between rounded-lg px-2 py-1.5 bg-card">
      <span className="text-muted-foreground">{label}</span>
      <span className={`tabular-nums ${strong ? "font-semibold" : ""}`}>{value}</span>
    </div>
  );
}