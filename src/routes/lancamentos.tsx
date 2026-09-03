import { createFileRoute, useSearch } from "@tanstack/react-router";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/finance/AppShell";
import { TransactionSheet } from "@/components/finance/TransactionSheet";
import { SwipeRow } from "@/components/finance/SwipeRow";
import { useFinance } from "@/lib/finance/store";
import { activeTransactions, currentMonthStartISO, dueUrgency, monthNames, monthNamesLong } from "@/lib/finance/calc";
import { useBrl, useBrlShort } from "@/lib/finance/money";
import { DueTag, urgencyRowClass } from "@/components/finance/DueTag";
import { toggleDoneWithUndo } from "@/lib/finance/undo";

import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { CalendarDays, Check, ChevronDown, LayoutList, Pencil, Search, Table2, Trash2 } from "lucide-react";
import { DaySheet } from "@/components/finance/DaySheet";
import { TransactionsMatrix } from "@/components/finance/TransactionsMatrix";
import { useIsLandscape } from "@/lib/use-orientation";
import { usePersistedState } from "@/lib/use-persisted-state";
import type { Transaction } from "@/lib/finance/types";

const filters = ["Todos", "Receitas", "Despesas", "Faturas", "Investimentos"] as const;

const searchSchema = z.object({
  filter: fallback(z.enum(filters), "Todos").default("Todos"),
  status: z.enum(["concluida", "pendente"]).optional(),
});

export const Route = createFileRoute("/lancamentos")({
  head: () => ({
    meta: [
      { title: "Lançamentos · Ora" },
      { name: "description", content: "Todos os lançamentos com busca e filtros rápidos." },
      { property: "og:title", content: "Lançamentos · Ora" },
      { property: "og:description", content: "Todos os lançamentos com busca e filtros rápidos." },
    ],
  }),
  validateSearch: zodValidator(searchSchema),
  component: Lancamentos,
});

function Lancamentos() {
  const state = useFinance();
  const brl = useBrl();
  const brlShort = useBrlShort();
  const search = useSearch({ from: "/lancamentos" });
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState(search.filter);
  const { removeTransaction, toggleTransactionDone } = state;
  const [showDone, setShowDone] = usePersistedState("ora.showDone", true);
  const [showPast, setShowPast] = usePersistedState("ora.showPast", false);
  const [openMonths, setOpenMonths] = useState<Record<string, boolean>>({});
  const landscape = useIsLandscape();
  const [viewPref, setViewPref] = usePersistedState<"auto" | "list" | "matrix">(
    "ora.txView",
    "auto",
    (v) => v === "auto" || v === "list" || v === "matrix",
  );
  const matrix = viewPref === "auto" ? landscape : viewPref === "matrix";

  const toggleView = () => {
    if (viewPref === "auto") {
      setViewPref(matrix ? "list" : "matrix");
    } else {
      setViewPref("auto");
    }
  };

  // Estado derivado da URL: status=concluida/pendente
  const statusFilter = search.status;
  useEffect(() => {
    if (statusFilter === "concluida") setShowDone(true);
    else if (statusFilter === "pendente") setShowDone(false);
  }, [statusFilter]);

  const [editing, setEditing] = useState<Transaction | null>(null);
  const [dayEditing, setDayEditing] = useState<Transaction | null>(null);

  const monthStart = currentMonthStartISO();

  const list = useMemo(() => {
    const cardIds = new Set(state.categories.filter((c) => c.isCard).map((c) => c.id));
    const all = activeTransactions(state).slice().sort((a, b) => a.date.localeCompare(b.date));
    return all.filter((t) => {
      const isInvoice = !!t.categoryId && cardIds.has(t.categoryId) && t.type === "despesa";
      if (filter === "Receitas" && t.type !== "receita") return false;
      if (filter === "Despesas" && (t.type !== "despesa" || isInvoice)) return false;
      if (filter === "Faturas" && !isInvoice) return false;
      if (filter === "Investimentos" && t.type !== "investimento") return false;
      if (statusFilter === "concluida" && !t.done) return false;
      if (statusFilter === "pendente" && t.done) return false;
      if (!statusFilter && !showDone && t.done) return false;
      if (!showPast && t.date < monthStart) return false;
      if (q.trim() && !t.description.toLowerCase().includes(q.toLowerCase())) return false;
      return true;
    });
  }, [state, q, filter, statusFilter, showDone, showPast, monthStart]);

  const countDone = statusFilter ? statusFilter === "concluida" : showDone;
  const grouped = useMemo(() => {
    const map = new Map<string, typeof list>();
    for (const t of list) {
      const key = t.date.slice(0, 7);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(t);
    }
    const rank = (t: Transaction) => (t.type === "receita" ? 0 : t.type === "despesa" ? 1 : 2);
    let acc = 0;
    return [...map.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([key, items]) => {
        const sorted = items
          .slice()
          .sort((a, b) => rank(a) - rank(b) || b.amount - a.amount);
        const counted = countDone ? sorted : sorted.filter((t) => !t.done);
        const totalIn = counted.filter((t) => t.type === "receita").reduce((s, t) => s + t.amount, 0);
        const totalOut = counted.filter((t) => t.type === "despesa").reduce((s, t) => s + t.amount, 0);
        acc += totalIn - totalOut;
        return { key, items: sorted, totalIn, totalOut, net: totalIn - totalOut, acc };
      });
  }, [list, countDone]);


  const totals = useMemo(
    () =>
      grouped.reduce(
        (s, g) => ({ in: s.in + g.totalIn, out: s.out + g.totalOut }),
        { in: 0, out: 0 },
      ),
    [grouped],
  );

  const isSearching = q.trim().length > 0;

  return (
    <AppShell
      subtitle="Registros"
      title="Lançamentos"
      wide={matrix}
      action={
        <button
          type="button"
          onClick={toggleView}
          aria-label={
            viewPref === "auto"
              ? `Automático: ${matrix ? "tabela" : "lista"}`
              : viewPref === "matrix"
                ? "Travado em tabela"
                : "Travado em lista"
          }
          title={
            viewPref === "auto"
              ? `Automático (${matrix ? "tabela" : "lista"}) — clique para travar`
              : viewPref === "matrix"
                ? "Travado em tabela — clique para automático"
                : "Travado em lista — clique para automático"
          }
          className={`press flex h-9 w-9 items-center justify-center rounded-full border bg-card transition-colors ${
            viewPref === "auto" ? "text-muted-foreground hover:text-foreground" : "text-foreground"
          }`}
        >
          {matrix ? <LayoutList className="h-4 w-4" /> : <Table2 className="h-4 w-4" />}
        </button>
      }
    >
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

      <div className="flex items-center justify-between gap-3 rounded-2xl border bg-card px-4 py-2.5 shadow-soft">
        <label className={`flex items-center gap-2 text-[11px] font-medium ${statusFilter ? "text-foreground" : "text-muted-foreground"}`}>
          <Switch
            checked={statusFilter ? statusFilter === "concluida" : showDone}
            onCheckedChange={setShowDone}
            disabled={!!statusFilter}
            aria-label={statusFilter ? `Concluídas: ${statusFilter === "concluida" ? "sim" : "não"}` : "Exibir concluídas"}
          />
          {statusFilter === "concluida" ? "Concluídas" : statusFilter === "pendente" ? "Pendentes" : "Concluídas"}
        </label>
        <label className="flex items-center gap-2 text-[11px] font-medium text-muted-foreground">
          <Switch checked={showPast} onCheckedChange={setShowPast} aria-label="Exibir meses passados" />
          Histórico
        </label>
      </div>

      {matrix && <TransactionsMatrix items={list} />}

      {!matrix && grouped.length === 0 && (
        <div className="rounded-3xl border bg-card p-8 text-center text-sm text-muted-foreground shadow-soft">
          Nada por aqui ainda. Toque no + para criar seu primeiro lançamento.
        </div>
      )}

      {!matrix && grouped.map(({ key, items, totalIn, totalOut, net, acc }) => {
        const label =
          filter === "Todos"
            ? (monthNames[Number(key.slice(5, 7)) - 1] ?? key)
            : (monthNamesLong[Number(key.slice(5, 7)) - 1] ?? key);
        const showIn = filter === "Todos" || filter === "Receitas";
        const showOut = filter === "Todos" || filter === "Despesas" || filter === "Faturas";
        const showBalance = filter === "Todos";
        const open = isSearching ? true : !!openMonths[key];
        return (
          <section key={key} className="rounded-3xl border bg-card shadow-soft overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenMonths((p) => ({ ...p, [key]: !open }))}
              className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 hover:bg-muted/40 transition-colors sm:flex sm:flex-wrap sm:justify-between"
              aria-expanded={open}
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "" : "-rotate-90"}`}
                />
                <span className="truncate whitespace-nowrap text-sm font-semibold">{label}</span>
                <span className="shrink-0 text-[10px] text-muted-foreground">· {items.length}</span>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1 text-[10px] tabular-nums text-muted-foreground">
                {showIn && <span className="text-income">+{brlShort(totalIn)}</span>}
                {showOut && <span className="text-expense">−{brlShort(totalOut)}</span>}
                {showBalance && (
                  <>
                    <span className={net >= 0 ? "font-semibold text-income" : "font-semibold text-expense"}>
                      {brlShort(net)}
                    </span>
                    <span className="font-semibold text-foreground">{brlShort(acc)}</span>
                  </>
                )}
              </div>
            </button>
            {open && (
            <ul className="divide-y">
              {items.map((t) => {
                const acc = state.accounts.find((a) => a.id === t.accountId);
                const cat = state.categories.find((c) => c.id === t.categoryId);
                const sign = t.type === "receita" ? "+" : t.type === "despesa" ? "−" : "";
                const tone = t.type === "receita" ? "text-income" : t.type === "despesa" ? "text-expense" : "text-foreground";
                const urgency = t.done ? null : dueUrgency(t.date);
                return (
                  <SwipeRow
                    key={t.id}
                    done={!!t.done}
                    onSwipeRight={() => toggleDoneWithUndo(t, toggleTransactionDone)}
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

                          onClick={() => removeTransaction(t.id)}
                          aria-label="Excluir"
                          className="h-9 w-9 grid place-items-center rounded-full bg-expense-soft"
                        >
                          <Trash2 className="h-4 w-4 text-expense" />
                        </button>
                      </>
                    }
                  >
                    <div className={`grid grid-cols-[28px_1fr_auto] items-center gap-2.5 py-3 pl-3 pr-4 transition-opacity ${t.done ? "opacity-55" : ""} ${urgencyRowClass(urgency)}`}>
                      <div
                        className="h-7 w-7 rounded-full grid place-items-center text-[11px] font-semibold"
                        style={
                          t.done
                            ? undefined
                            : { background: (cat?.color ?? "#94a3b8") + "22", color: cat?.color ?? "#64748b" }
                        }
                      >
                        {t.done
                          ? <span className="h-7 w-7 rounded-full grid place-items-center bg-income-soft"><Check className="h-3.5 w-3.5 text-income" /></span>
                          : (cat?.name ?? t.description).slice(0, 1)}
                      </div>
                      <div className="min-w-0 overflow-hidden">
                        <div className="flex items-center min-w-0">
                          <span className={`text-sm font-medium truncate whitespace-nowrap ${t.done ? "line-through decoration-[1.5px] decoration-muted-foreground/70" : ""}`}>
                            {t.description}
                          </span>
                          <DueTag urgency={urgency} />
                        </div>

                        <div className="text-[11px] text-muted-foreground truncate whitespace-nowrap">
                          <span className="font-medium text-foreground/70">dia {Number(t.date.slice(8, 10)) || 1}</span>
                          {acc?.name ? <span> · {acc.name}</span> : null}
                          {t.done && <span className="ml-1 text-income">· concluído</span>}
                          {t.scenarioId && <span className="ml-1 text-info">· cenário</span>}
                        </div>
                      </div>
                      <div className={`text-sm font-semibold tabular-nums text-right whitespace-nowrap ${t.done ? "text-muted-foreground line-through decoration-[1.5px]" : tone}`}>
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

      {!matrix && grouped.length > 0 && (
        <div className="flex items-center justify-between gap-3 px-5 py-3 text-[11px] tabular-nums">
          <span className="font-semibold uppercase tracking-wide text-muted-foreground">Total</span>
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            {(filter === "Todos" || filter === "Receitas") && (
              <span className="text-income">+{brlShort(totals.in)}</span>
            )}
            {(filter === "Todos" || filter === "Despesas" || filter === "Faturas") && (
              <span className="text-expense">−{brlShort(totals.out)}</span>
            )}
            <span className={`font-semibold ${totals.in - totals.out >= 0 ? "text-income" : "text-expense"}`}>
              ={brlShort(totals.in - totals.out)}
            </span>
          </div>
        </div>
      )}

      <DaySheet transaction={dayEditing} onClose={() => setDayEditing(null)} />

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