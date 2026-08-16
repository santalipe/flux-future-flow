import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { AppShell } from "@/components/finance/AppShell";
import { TransactionSheet } from "@/components/finance/TransactionSheet";
import { SwipeRow } from "@/components/finance/SwipeRow";
import { useFinance } from "@/lib/finance/store";
import { activeTransactions, brl, formatMonthKey } from "@/lib/finance/calc";
import { Input } from "@/components/ui/input";
import { ChevronDown, Copy, Pencil, Search, Trash2 } from "lucide-react";
import type { Transaction } from "@/lib/finance/types";

const filters = ["Todos", "Receitas", "Despesas", "Faturas", "Investimentos"] as const;

export const Route = createFileRoute("/lancamentos")({
  head: () => ({
    meta: [
      { title: "Lançamentos · Ora" },
      { name: "description", content: "Todos os lançamentos com busca e filtros rápidos." },
      { property: "og:title", content: "Lançamentos · Ora" },
      { property: "og:description", content: "Todos os lançamentos com busca e filtros rápidos." },
    ],
  }),
  component: Lancamentos,
});

function Lancamentos() {
  const state = useFinance();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<(typeof filters)[number]>("Todos");
  const { removeTransaction, addTransaction } = state;
  const [openMonths, setOpenMonths] = useState<Record<string, boolean>>({});
  const [editing, setEditing] = useState<Transaction | null>(null);

  const list = useMemo(() => {
    const cardIds = new Set(state.categories.filter((c) => c.isCard).map((c) => c.id));
    const all = activeTransactions(state).slice().sort((a, b) => a.date.localeCompare(b.date));
    return all.filter((t) => {
      const isInvoice = !!t.categoryId && cardIds.has(t.categoryId) && t.type === "despesa";
      if (filter === "Receitas" && t.type !== "receita") return false;
      if (filter === "Despesas" && (t.type !== "despesa" || isInvoice)) return false;
      if (filter === "Faturas" && !isInvoice) return false;
      if (filter === "Investimentos" && t.type !== "investimento") return false;
      if (q.trim() && !t.description.toLowerCase().includes(q.toLowerCase())) return false;
      return true;
    });
  }, [state, q, filter]);

  const grouped = useMemo(() => {
    const map = new Map<string, typeof list>();
    for (const t of list) {
      const key = t.date.slice(0, 7);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(t);
    }
    return [...map.entries()];
  }, [list]);

  const isSearching = q.trim().length > 0;

  return (
    <AppShell subtitle="Registros" title="Lançamentos">
      <div className="relative">
        <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar por descrição…"
          className="pl-9 h-11 rounded-2xl bg-card"
        />
      </div>
      <div className="flex gap-2 overflow-x-auto -mx-4 px-4 no-scrollbar">
        {filters.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`shrink-0 px-4 py-2 rounded-full text-xs font-medium border transition-all ${
              filter === f ? "bg-foreground text-background border-transparent" : "bg-card text-muted-foreground"
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {grouped.length === 0 && (
        <div className="rounded-3xl border bg-card p-8 text-center text-sm text-muted-foreground shadow-soft">
          Nada por aqui ainda. Toque no + para criar seu primeiro lançamento.
        </div>
      )}

      {grouped.map(([key, items]) => {
        const label = formatMonthKey(key);
        const totalIn = items.filter((t) => t.type === "receita").reduce((s, t) => s + t.amount, 0);
        const totalOut = items.filter((t) => t.type === "despesa").reduce((s, t) => s + t.amount, 0);
        const showIn = filter === "Todos" || filter === "Receitas";
        const showOut = filter === "Todos" || filter === "Despesas" || filter === "Faturas";
        const open = isSearching ? true : !!openMonths[key];
        return (
          <section key={key} className="rounded-3xl border bg-card shadow-soft overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenMonths((p) => ({ ...p, [key]: !open }))}
              className="w-full flex items-center justify-between gap-3 px-4 py-3 hover:bg-muted/40 transition-colors"
              aria-expanded={open}
            >
              <div className="flex items-center gap-2 min-w-0">
                <ChevronDown
                  className={`h-4 w-4 text-muted-foreground transition-transform shrink-0 ${open ? "" : "-rotate-90"}`}
                />
                <span className="text-sm font-semibold capitalize truncate whitespace-nowrap">{label}</span>
                <span className="text-[11px] text-muted-foreground shrink-0">· {items.length}</span>
              </div>
              <div className="text-[11px] text-muted-foreground whitespace-nowrap shrink-0">
                {showIn && <span className="text-income">+{brl(totalIn)}</span>}
                {showIn && showOut && " · "}
                {showOut && <span className="text-expense">−{brl(totalOut)}</span>}
              </div>
            </button>
            {open && (
            <ul className="divide-y">
              {items.map((t) => {
                const acc = state.accounts.find((a) => a.id === t.accountId);
                const cat = state.categories.find((c) => c.id === t.categoryId);
                const sign = t.type === "receita" ? "+" : t.type === "despesa" ? "−" : "";
                const tone = t.type === "receita" ? "text-income" : t.type === "despesa" ? "text-expense" : "text-foreground";
                return (
                  <SwipeRow
                    key={t.id}
                    actions={
                      <>
                        <button
                          onClick={() => setEditing(t)}
                          aria-label="Editar"
                          className="h-9 w-9 grid place-items-center rounded-full bg-muted"
                        >
                          <Pencil className="h-4 w-4 text-muted-foreground" />
                        </button>
                        <button
                          onClick={() => { const { id: _id, groupId: _g, ...copy } = t; addTransaction(copy); }}
                          aria-label="Duplicar"
                          className="h-9 w-9 grid place-items-center rounded-full bg-muted"
                        >
                          <Copy className="h-4 w-4 text-muted-foreground" />
                        </button>
                        <button
                          onClick={() => removeTransaction(t.id)}
                          aria-label="Excluir"
                          className="h-9 w-9 grid place-items-center rounded-full bg-expense-soft"
                        >
                          <Trash2 className="h-4 w-4 text-expense" />
                        </button>
                      </>
                    }
                  >
                    <div className="grid grid-cols-[28px_1fr_auto] items-center gap-2.5 py-3 pl-3 pr-4">
                      <div className="h-7 w-7 rounded-full grid place-items-center text-[11px] font-semibold" style={{ background: (cat?.color ?? "#94a3b8") + "22", color: cat?.color ?? "#64748b" }}>
                        {(cat?.name ?? t.description).slice(0, 1)}
                      </div>
                      <div className="min-w-0 overflow-hidden">
                        <div className="text-sm font-medium truncate whitespace-nowrap">{t.description}</div>
                        <div className="text-[11px] text-muted-foreground truncate whitespace-nowrap">
                          {acc?.name}
                          {t.scenarioId && <span className="ml-1 text-info">· cenário</span>}
                        </div>
                      </div>
                      <div className={`text-sm font-semibold tabular-nums text-right whitespace-nowrap ${tone}`}>
                        {sign}{brl(t.amount)}
                      </div>
                    </div>
                  </SwipeRow>
                );
              })}
            </ul>
            )}
          </section>
        );
      })}

      <TransactionSheet />
      {editing && (
        <TransactionSheet
          edit={editing}
          open
          onOpenChange={(v) => { if (!v) setEditing(null); }}
        />
      )}
    </AppShell>
  );
}