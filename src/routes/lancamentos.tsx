import { createFileRoute, useSearch } from "@tanstack/react-router";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/finance/AppShell";
import { FilterDock, HomeDockRow } from "@/components/finance/FilterDock";
import { QuickAddTrigger } from "@/components/finance/QuickAddFab";
import { TransactionSheet } from "@/components/finance/TransactionSheet";
import { SwipeRow } from "@/components/finance/SwipeRow";
import { LongPressText } from "@/components/finance/LongPressText";
import { useFinance } from "@/lib/finance/store";
import { currentMonthStartISO, dueUrgency, effectiveTransactions, monthNames, monthNamesLong } from "@/lib/finance/calc";
import { isVirtualInvoice } from "@/lib/finance/cards";
import { useBrl, useBrlShort } from "@/lib/finance/money";
import { DueTag, urgencyRowClass } from "@/components/finance/DueTag";
import { toggleDoneWithUndo } from "@/lib/finance/undo";
import { TransactionDeleteButton } from "@/components/finance/TransactionDeleteAction";

import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { CalendarDays, Check, ChevronDown, Maximize2, Pencil, Search } from "lucide-react";
import { DaySheet } from "@/components/finance/DaySheet";
import { TransactionsMatrix } from "@/components/finance/TransactionsMatrix";
import { usePersistedState } from "@/lib/use-persisted-state";
import type { Transaction } from "@/lib/finance/types";
import { Button } from "@/components/ui/button";
import { SmoothDisclosure } from "@/components/ui/smooth-disclosure";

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
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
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
  const { toggleTransactionDone } = state;
  const [showDone, setShowDone] = usePersistedState("ora.showDone", true);
  const [showPast, setShowPast] = usePersistedState("ora.showPast", false);
  const [openMonths, setOpenMonths] = useState<Record<string, boolean>>({});
  const [fullscreenMatrix, setFullscreenMatrix] = useState(false);

  const enterFullscreen = async () => {
    setFullscreenMatrix(true);
    try {
      await document.documentElement.requestFullscreen?.();
    } catch {
      // O Safari do iOS pode recusar a API; a camada fixa ainda ocupa 100dvh.
    }
    if (window.matchMedia("(pointer: coarse)").matches) {
      try {
        const orientation = screen.orientation as ScreenOrientation & {
          lock?: (orientation: "landscape") => Promise<void>;
        };
        await orientation.lock?.("landscape");
      } catch {
        // Browsers without orientation locking use the rotated fullscreen layer.
      }
    }
  };

  const exitFullscreen = async () => {
    setFullscreenMatrix(false);
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // A camada fixa já foi fechada.
      }
    }
  };

  useEffect(() => {
    if (!fullscreenMatrix) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.fullscreenElement) void exitFullscreen();
    };
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) setFullscreenMatrix(false);
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => {
      screen.orientation?.unlock?.();
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
    };
  }, [fullscreenMatrix]);

  // Estado derivado da URL: status=concluida/pendente
  const statusFilter = search.status;
  useEffect(() => {
    if (statusFilter === "concluida") setShowDone(true);
    else if (statusFilter === "pendente") setShowDone(false);
  }, [statusFilter]);

  const [editing, setEditing] = useState<Transaction | null>(null);
  const [dayEditing, setDayEditing] = useState<Transaction | null>(null);

  const monthStart = currentMonthStartISO();
  const rawById = useMemo(
    () => new Map(state.transactions.map((t) => [t.id, t])),
    [state.transactions],
  );

  const visible = useMemo(() => {
    const cardIds = new Set(state.categories.filter((c) => c.isCard).map((c) => c.id));
    const all = effectiveTransactions(state).slice().sort((a, b) => a.date.localeCompare(b.date));
    const keep = (t: Transaction) => {
      // Transferências entre contas têm histórico próprio e não entram aqui nem nos totais.
      if (t.type === "transferencia") return false;
      const isInvoice = !!t.categoryId && cardIds.has(t.categoryId) && t.type === "despesa";
      if (filter === "Receitas" && t.type !== "receita") return false;
      if (filter === "Despesas" && (t.type !== "despesa" || isInvoice)) return false;
      if (filter === "Faturas" && !isInvoice) return false;
      if (filter === "Investimentos" && t.type !== "investimento") return false;
      // Meses passados com algo não concluído sempre aparecem, mesmo com o histórico desligado.
      if (!showPast && t.date < monthStart && t.done) return false;
      if (q.trim() && !t.description.toLowerCase().includes(q.toLowerCase())) return false;
      return true;
    };
    const list = all.filter((t) => {
      if (!keep(t)) return false;
      if (statusFilter === "concluida") return !!t.done;
      if (statusFilter === "pendente") return !t.done;
      return showDone || !t.done;
    });
    // A tabela horizontal mostra sempre as concluídas — o interruptor da página
    // só vale para a lista.
    const matrix = all.filter(keep);
    return { list, matrix };
  }, [state, q, filter, statusFilter, showDone, showPast, monthStart]);

  const list = visible.list;

  const countDone = statusFilter ? statusFilter === "concluida" : showDone;
  const grouped = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const t of list) {
      const key = t.date.slice(0, 7);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(t);
    }
    const rank = (t: Transaction) => (t.type === "receita" ? 0 : t.type === "despesa" ? 1 : 2);
    return [...map.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([key, items]) => {
        const sorted = items
          .slice()
          .sort((a, b) => rank(a) - rank(b) || b.amount - a.amount);
        const counted = countDone ? sorted : sorted.filter((t) => !t.done);
        const totalIn = counted.filter((t) => t.type === "receita").reduce((s, t) => s + t.amount, 0);
        const totalOut = counted.filter((t) => t.type === "despesa").reduce((s, t) => s + t.amount, 0);
        return { key, items: sorted, totalIn, totalOut, net: totalIn - totalOut };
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

  if (fullscreenMatrix) {
    return (
      <div
        className="matrix-fullscreen fixed z-[70] overflow-hidden bg-background"
      >
        <TransactionsMatrix
          items={visible.matrix}
          filter={filter}
          includeDone
          fullscreen
          onExitFullscreen={() => void exitFullscreen()}
        />
      </div>
    );
  }

  return (
    <AppShell
      subtitle="Registros"
      title="Lançamentos"
      action={
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => void enterFullscreen()}
          aria-label="Abrir tabela em tela cheia"
          title="Tabela em tela cheia"
          className="press rounded-full border-transparent bg-primary text-primary-foreground shadow-sm hover:bg-primary/90"
        >
          <Maximize2 className="h-4 w-4" />
        </Button>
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

      {grouped.length === 0 && (
        <div className="rounded-3xl border bg-card p-8 text-center text-sm text-muted-foreground shadow-soft">
          Nada por aqui ainda. Toque no + para criar seu primeiro lançamento.
        </div>
      )}

      {grouped.map(({ key, items, totalIn, totalOut, net }) => {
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
                  </>
                )}
              </div>
            </button>
            <SmoothDisclosure open={open}>
            <ul>
              {items.map((t) => {
                const cat = state.categories.find((c) => c.id === t.categoryId);
                const sign = t.type === "receita" ? "+" : t.type === "despesa" ? "−" : "";
                const tone = t.type === "receita" ? "text-income" : t.type === "despesa" ? "text-expense" : "text-foreground";
                const urgency = t.done ? null : dueUrgency(t.date);
                const raw = rawById.get(t.id) ?? t;
                const row = (
                  <div className={`flex items-center gap-2.5 py-1.5 px-5 transition-opacity ${t.done ? "opacity-55" : ""} ${urgencyRowClass(urgency)}`}>
                    <div
                      className="h-7 w-7 shrink-0 rounded-full grid place-items-center text-xs font-semibold tabular-nums"
                      style={
                        t.done
                          ? undefined
                          : { background: (cat?.color ?? "#94a3b8") + "22", color: cat?.color ?? "#64748b" }
                      }
                    >
                      {t.done
                        ? <span className="h-7 w-7 rounded-full grid place-items-center bg-income-soft"><Check className="h-3.5 w-3.5 text-income" /></span>
                        : Number(t.date.slice(8, 10)) || 1}
                    </div>
                    <div className="min-w-0 flex-1 flex items-center">
                      <LongPressText
                        text={t.description}
                        className={`min-w-0 flex-1 text-sm font-medium ${t.done ? "line-through decoration-[1.5px] decoration-muted-foreground/70" : ""}`}
                      />
                      <DueTag urgency={urgency} />
                    </div>
                    <div className={`text-sm font-semibold tabular-nums text-right whitespace-nowrap ${t.done ? "text-muted-foreground line-through decoration-[1.5px]" : tone}`}>
                      {sign}{brl(t.amount)}
                    </div>
                  </div>
                );
                if (isVirtualInvoice(t)) return <li key={t.id}>{row}</li>;
                return (
                  <SwipeRow
                    key={t.id}
                    done={!!t.done}
                    onSwipeRight={() => toggleDoneWithUndo(raw, toggleTransactionDone)}
                    actions={

                      <>
                        <button
                          onClick={() => setDayEditing(raw)}
                          aria-label="Mudar o dia"
                          className="h-9 w-9 grid place-items-center rounded-full bg-muted"
                        >
                          <CalendarDays className="h-4 w-4 text-muted-foreground" />
                        </button>
                        <button
                          onClick={() => setEditing(raw)}
                          aria-label="Editar"
                          className="h-9 w-9 grid place-items-center rounded-full bg-muted"
                        >
                          <Pencil className="h-4 w-4 text-muted-foreground" />
                        </button>
                        <TransactionDeleteButton transaction={raw} />
                      </>
                    }
                  >
                    {row}
                  </SwipeRow>
                );
              })}
            </ul>
            </SmoothDisclosure>
          </section>
        );
      })}

      {grouped.length > 0 && (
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
      <FilterDock>
        <HomeDockRow>
          <QuickAddTrigger dock />
          {filters.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`press h-10 shrink-0 rounded-full border px-4 text-xs font-medium transition-all ${
                filter === f ? "bg-foreground text-background border-transparent" : "bg-card text-muted-foreground"
              }`}
            >
              {f}
            </button>
          ))}
        </HomeDockRow>
      </FilterDock>
    </AppShell>
  );
}