import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { AppShell } from "@/components/finance/AppShell";
import { useFinance } from "@/lib/finance/store";
import {
  brl,
  currentDateParts,
  isoDate,
  monthNamesLong,
} from "@/lib/finance/calc";

export const Route = createFileRoute("/faturas")({
  head: () => ({
    meta: [{ title: "Faturas · Ora" }],
  }),
  component: FaturasPage,
});

function FaturasPage() {
  const { categories, accounts, transactions, addTransaction, removeTransaction } = useFinance();
  const cards = categories.filter((c) => c.isCard);
  const now = currentDateParts();
  const months = Array.from({ length: 12 - now.month }, (_, i) => now.month + i);
  const [activeCard, setActiveCard] = useState(cards[0]?.id ?? "");

  const current = cards.find((c) => c.id === activeCard) ?? cards[0];

  const monthTotals = useMemo(() => {
    if (!current) return [] as { month: number; total: number; ids: string[] }[];
    return months.map((m) => {
      const inMonth = transactions.filter((t) => {
        if (t.categoryId !== current.id || t.type !== "despesa") return false;
        if (t.scenarioId) return false;
        const [y, mm] = t.date.split("-").map(Number);
        return y === now.year && mm - 1 === m;
      });
      return {
        month: m,
        total: inMonth.reduce((s, t) => s + t.amount, 0),
        ids: inMonth.map((t) => t.id),
      };
    });
  }, [months, transactions, current, now.year]);

  const yearTotal = monthTotals.reduce((s, m) => s + m.total, 0);

  function setMonthValue(month: number, value: number, ids: string[]) {
    ids.forEach((id) => removeTransaction(id));
    if (value > 0 && current) {
      const accountId =
        accounts.find((a) => a.name.toLowerCase().includes(current.name.toLowerCase().replace("cartão ", "")))?.id ??
        accounts[0]?.id;
      if (!accountId) return;
      addTransaction({
        type: "despesa",
        description: `Fatura ${current.name.replace("Cartão ", "")}`,
        amount: value,
        date: isoDate(now.year, month, 10),
        categoryId: current.id,
        accountId,
      });
    }
  }

  return (
    <AppShell title="Faturas" subtitle="Cartões · mês a mês">
      <Link
        to="/"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="h-4 w-4" /> voltar
      </Link>

      {cards.length === 0 && (
        <div className="rounded-3xl border bg-card p-6 text-sm text-muted-foreground">
          Nenhum cartão cadastrado.
        </div>
      )}

      {cards.length > 0 && (
        <>
          <div className="flex gap-2 overflow-x-auto -mx-4 px-4 pb-1">
            {cards.map((c) => {
              const active = c.id === current?.id;
              return (
                <button
                  key={c.id}
                  onClick={() => setActiveCard(c.id)}
                  className={`shrink-0 flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
                    active
                      ? "bg-foreground text-background border-foreground"
                      : "bg-card text-foreground"
                  }`}
                >
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} />
                  {c.name.replace("Cartão ", "")}
                </button>
              );
            })}
          </div>

          <section className="rounded-3xl bg-foreground text-background p-6 shadow-card">
            <div className="text-xs uppercase tracking-wider opacity-70">Total do ano</div>
            <div className="mt-1 text-3xl font-semibold tabular-nums">{brl(yearTotal)}</div>
            <div className="mt-1 text-xs opacity-70">
              {current?.name} · {months.length} meses restantes
            </div>
          </section>

          <section className="rounded-3xl border bg-card shadow-soft divide-y">
            {monthTotals.map(({ month, total, ids }) => (
              <MonthRow
                key={month}
                label={monthNamesLong[month]}
                value={total}
                onSave={(v) => setMonthValue(month, v, ids)}
              />
            ))}
          </section>

          <p className="text-xs text-muted-foreground px-1">
            Os valores lançados aqui aparecem automaticamente como despesa do mês correspondente na aba Plano.
          </p>
        </>
      )}
    </AppShell>
  );
}

function MonthRow({
  label,
  value,
  onSave,
}: {
  label: string;
  value: number;
  onSave: (v: number) => void;
}) {
  const [draft, setDraft] = useState<string>(value ? String(value) : "");
  const [focused, setFocused] = useState(false);

  // keep draft in sync when value changes externally (and not focused)
  const displayValue = focused ? draft : value ? String(value) : "";

  return (
    <div className="flex items-center justify-between gap-4 p-4">
      <div className="text-sm font-medium capitalize">{label}</div>
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground">R$</span>
        <input
          inputMode="decimal"
          value={displayValue}
          placeholder="0"
          onFocus={() => {
            setDraft(value ? String(value) : "");
            setFocused(true);
          }}
          onChange={(e) => setDraft(e.target.value.replace(",", "."))}
          onBlur={() => {
            setFocused(false);
            const parsed = Number(draft);
            if (!Number.isNaN(parsed) && parsed !== value) onSave(parsed);
          }}
          className="w-28 rounded-xl border bg-background px-3 py-2 text-right text-sm font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-foreground/10"
        />
      </div>
    </div>
  );
}
