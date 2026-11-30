import { useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronRight, Minimize2 } from "lucide-react";
import { useFinance } from "@/lib/finance/store";
import { MatrixRowActions } from "@/components/finance/MatrixRowActions";
import { TransactionSheet } from "@/components/finance/TransactionSheet";
import { usePersistedState } from "@/lib/use-persisted-state";
import { Button } from "@/components/ui/button";
import { LongPressText } from "@/components/finance/LongPressText";

import {
  currentDateParts,
  horizonEndRel,
  splitRelMonth,
  daysInMonth,
  isoDate,
  monthNames,
} from "@/lib/finance/calc";
import { useBrlShort } from "@/lib/finance/money";

import type { Transaction, TxType } from "@/lib/finance/types";
import { isVirtualInvoice } from "@/lib/finance/cards";
import { groupMatrixTransactions, matrixGroup, matrixLabel } from "@/lib/finance/matrix-grouping";
import { matrixTotal } from "@/lib/finance/matrix-totals";
import { matrixNetWorthSeries } from "@/lib/finance/matrix-net-worth";

type GroupKey = "receita" | "despesa" | "fatura" | "investimento";

const GROUPS: { key: GroupKey; label: string; tone: string }[] = [
  { key: "receita", label: "Receitas", tone: "text-income" },
  { key: "despesa", label: "Despesas", tone: "text-expense" },
  { key: "fatura", label: "Faturas", tone: "text-info" },
  { key: "investimento", label: "Investimentos", tone: "text-investment" },
];

interface Row {
  key: string;
  label: string;
  sub?: string;
  group: GroupKey;
  type: TxType;
  categoryId?: string;
  accountId: string;
  day: number;
  cells: Record<string, Transaction[]>;
  total: number;
}

export function TransactionsMatrix({
  items,
  filter = "Todos",
  includeDone = false,
  fullscreen = false,
  onExitFullscreen,
}: {
  items: Transaction[];
  filter?: string;
  includeDone?: boolean;
  fullscreen?: boolean;
  onExitFullscreen?: () => void;
}) {
  const state = useFinance();
  const brlShort = useBrlShort();
  const { updateTransaction, addTransaction, removeTransaction } = state;
  const isAll = filter === "Todos";

  const [collapsed, setCollapsed] = usePersistedState<Partial<Record<GroupKey, boolean>>>(
    "ora.matrixCollapsed",
    {},
    (v) => !!v && typeof v === "object",
  );
  const toggleGroup = (key: GroupKey) =>
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));



  const cardIds = useMemo(
    () => new Set(state.categories.filter((c) => c.isCard).map((c) => c.id)),
    [state.categories],
  );
  const rawById = useMemo(
    () => new Map(state.transactions.map((t) => [t.id, t])),
    [state.transactions],
  );

  const months = useMemo(() => {
    const { year, month } = currentDateParts();
    const set = new Set<string>();
    for (let rel = month; rel <= horizonEndRel(year); rel++) {
      const real = splitRelMonth(year, rel);
      set.add(`${real.year}-${String(real.month + 1).padStart(2, "0")}`);
    }
    for (const t of items) set.add(t.date.slice(0, 7));
    return [...set].sort();
  }, [items]);

  const groups = useMemo(() => {
    const rows = new Map<string, Row>();
    for (const [key, transactions] of groupMatrixTransactions(items, cardIds)) {
      for (const t of transactions) {
      const group = matrixGroup(t, cardIds);
      let row = rows.get(key);
      if (!row) {
        row = {
          key,
          label: matrixLabel(t.description) || t.description,
          sub: state.categories.find((c) => c.id === t.categoryId)?.name,
          group,
          type: t.type,
          categoryId: t.categoryId,
          accountId: t.accountId,
          day: Number(t.date.slice(8, 10)) || 1,
          cells: {},
          total: 0,
        };
        rows.set(key, row);
      }
      const mk = t.date.slice(0, 7);
      (row.cells[mk] ??= []).push(t);
      row.total += matrixTotal([t], includeDone);
      }
    }

    const all = [...rows.values()];
    return GROUPS.map((g) => {
      const list = all.filter((r) => r.group === g.key).sort((a, b) => b.total - a.total);
      const perMonth: Record<string, number> = {};
      for (const r of list)
        for (const m of months)
          perMonth[m] = (perMonth[m] ?? 0) + matrixTotal(r.cells[m] ?? [], includeDone);
      return { ...g, rows: list, perMonth, total: list.reduce((s, r) => s + r.total, 0) };
    }).filter((g) => g.rows.length > 0);
  }, [items, cardIds, months, state.categories, includeDone]);

  const footer = useMemo(() => {
    const income = groups.find((g) => g.key === "receita");
    const outs = groups.filter((g) => g.key === "despesa" || g.key === "fatura");
    const rows = months.map((m) => {
      const inc = income?.perMonth[m] ?? 0;
      const out = outs.reduce((s, g) => s + (g.perMonth[m] ?? 0), 0);
      return { m, inc, out, net: inc - out };
    });
    return {
      rows,
      totalIn: rows.reduce((s, r) => s + r.inc, 0),
      totalOut: rows.reduce((s, r) => s + r.out, 0),
    };
  }, [groups, months]);

  const [editing, setEditing] = useState<{ row: string; month: string } | null>(null);
  const [rowEditing, setRowEditing] = useState<Transaction | null>(null);
  const [draft, setDraft] = useState("");


  function startEdit(row: Row, month: string) {
    const list = row.cells[month] ?? [];
    if (list.length > 1) return;
    setEditing({ row: row.key, month });
    setDraft("");
  }

  function commit(row: Row, month: string) {
    const list = row.cells[month] ?? [];
    const value = Number(draft.replace(/\D/g, ""));
    const existing = list[0];
    const stored = existing && !isVirtualInvoice(existing) ? rawById.get(existing.id) : undefined;
    if (!value) {
      if (stored) removeTransaction(stored.id);
    } else if (stored) {
      if (Math.round(stored.amount) !== value) updateTransaction(stored.id, { amount: value });
    } else {
      const year = Number(month.slice(0, 4));
      const mi = Number(month.slice(5, 7)) - 1;
      addTransaction({
        type: row.type,
        description: row.label,
        amount: value,
        date: isoDate(year, mi, Math.min(row.day, daysInMonth(year, mi))),
        categoryId: row.categoryId,
        accountId: row.accountId,
        recurrence: "none",
      });
    }
    setEditing(null);
    setDraft("");
  }

  if (!groups.length) {
    return (
      <div className="rounded-3xl border bg-card p-8 text-center text-sm text-muted-foreground shadow-soft">
        Nada por aqui ainda. Toque no + para criar seu primeiro lançamento.
      </div>
    );
  }

  const colClass = "w-[92px] min-w-[92px] max-w-[92px] text-right tabular-nums";
  const padClass = "pr-2";
  const lastColClass = colClass;
  const firstColClass = "sticky left-0 z-10 w-[160px] min-w-[160px] max-w-[160px] pl-5 pr-3";
  const headFirstColClass = "sticky left-0 top-0 z-40 w-[160px] min-w-[160px] max-w-[160px] pl-5 pr-3";
  // Tela cheia usa o mesmo fundo da tela; no modo card mantém bg-card.
  const surface = fullscreen ? "bg-background" : "bg-card";
  const subtotalSurface = isAll && groups.some((g) => !collapsed[g.key])
    ? "bg-matrix-subtotal"
    : surface;

  // Largura mínima = coluna de rótulo + uma coluna por mês + coluna Total.
  // Garante que cada coluna tenha espaço suficiente e a tabela role na horizontal,
  // em vez de comprimir/sobrepor os valores quando há muitos meses.
  const tableMinWidth = 160 + (months.length + 1) * 92;

  // Patrimônio projetado no fim de cada mês: mesma conta do card inicial e da Evolução.
  const netWorth = useMemo(() => matrixNetWorthSeries(state, months), [state, months]);
  const finalNetWorth = [...netWorth].reverse().find((v) => v !== null) ?? 0;

  const currentYear = currentDateParts().year;
  const monthLabel = (m: string) => {
    const mi = Number(m.slice(5, 7)) - 1;
    const y = Number(m.slice(0, 4));
    return y !== currentYear ? `${monthNames[mi]}/${String(y).slice(2)}` : monthNames[mi];
  };

  return (
    <div className={fullscreen ? "relative h-full w-full overflow-hidden bg-background" : "rounded-3xl border bg-card shadow-soft overflow-hidden"}>
      {fullscreen && onExitFullscreen && (
        <Button
          type="button"
          variant="secondary"
          size="icon"
          onClick={onExitFullscreen}
          aria-label="Sair da tela cheia"
          title="Sair da tela cheia"
          className="matrix-exit-btn absolute z-[80] h-8 w-8 rounded-full border shadow-sm"
        >
          <Minimize2 className="h-3.5 w-3.5" />
        </Button>
      )}
      <div className={fullscreen ? "no-scrollbar h-full w-full overflow-auto" : "no-scrollbar max-h-[calc(100dvh-170px)] landscape:max-h-[calc(100dvh-200px)] overflow-auto pr-3"}>
        <div className={fullscreen ? "matrix-table-layout" : undefined} style={fullscreen ? { minWidth: tableMinWidth + 32 } : undefined}>
        <table
          className="w-full border-separate border-spacing-0 text-[11px] table-fixed"
          style={{ minWidth: tableMinWidth }}
        >
          <colgroup>
            <col style={{ width: 160 }} />
            {months.map((m) => (
              <col key={m} style={{ width: 92 }} />
            ))}
            <col style={{ width: 92 }} />
          </colgroup>
          <thead>
            <tr className="text-[10px] uppercase tracking-wide text-muted-foreground">
              <th className={`${headFirstColClass} ${surface} py-2 text-left font-medium`}>
                Lançamento
              </th>
              {months.map((m) => (
                <th key={m} className={`${colClass} ${padClass} sticky top-0 z-30 ${surface} py-2 font-medium`}>
                  {monthLabel(m)}
                </th>
              ))}
              <th className={`${lastColClass} ${padClass} sticky top-0 z-30 ${surface} py-2 font-semibold text-foreground`}>
                Total
              </th>
            </tr>
          </thead>

          {groups.map((g) => (
            <tbody key={g.key}>
              {isAll && (
              <tr>
                <td className={`${firstColClass} ${subtotalSurface} py-2 border-b border-border/60 text-[10px] font-semibold uppercase tracking-wide`}>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => toggleGroup(g.key)}
                    aria-expanded={!collapsed[g.key]}
                    className={`press h-auto justify-start gap-1 rounded-none p-0 text-[10px] font-semibold uppercase tracking-wide hover:bg-transparent ${g.tone}`}
                  >
                    <ChevronRight
                      className={`h-3 w-3 transition-transform ${collapsed[g.key] ? "" : "rotate-90"}`}
                    />
                    {g.label}
                  </Button>
                </td>
                {months.map((m) => (
                  <td key={m} className={`${colClass} ${padClass} ${subtotalSurface} border-b border-border/60 py-2 text-[10px] font-semibold text-muted-foreground`}>
                    {g.perMonth[m] ? brlShort(g.perMonth[m] ?? 0) : "—"}
                  </td>
                ))}
                <td className={`${lastColClass} ${padClass} ${subtotalSurface} border-b border-border/60 py-2 text-[10px] font-semibold ${g.tone}`}>{brlShort(g.total)}</td>
              </tr>
              )}
              {(!isAll || !collapsed[g.key]) && g.rows.map((row) => {
                const series = Object.values(row.cells)
                  .flat()
                  .sort((a, b) => a.date.localeCompare(b.date));
                const realSeries = series
                  .filter((t) => !isVirtualInvoice(t))
                  .map((t) => rawById.get(t.id) ?? t);
                const base = realSeries[0];
                const catColor = state.categories.find((c) => c.id === row.categoryId)?.color;
                return (
                <tr key={row.key} className="border-t">
                  <td className={`${firstColClass} ${surface} py-2 border-t border-border/60`}>
                    <RowLabel
                      surface={surface}
                      actions={
                        base ? (
                          <MatrixRowActions
                            base={base}
                            series={realSeries}
                            onEdit={() => setRowEditing(base)}
                          />
                        ) : null
                      }
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          aria-hidden
                          className="h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ background: catColor ?? "currentColor" }}
                        />
                        <LongPressText text={row.label} className="min-w-0 flex-1 font-medium" />
                      </div>
                    </RowLabel>
                  </td>
                  {months.map((m) => {
                    const list = row.cells[m] ?? [];
                    const sum = list.reduce((s, t) => s + t.amount, 0);
                    const done = list.length > 0 && list.every((t) => t.done);
                    const isEditing = editing?.row === row.key && editing.month === m;
                    return (
                      <td key={m} className={`${colClass} border-t p-0`}>
                        {isEditing ? (
                          <input
                            autoFocus
                            onFocus={() => setDraft("")}
                            inputMode="numeric"
                            value={draft}
                            onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
                            onBlur={() => commit(row, m)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") commit(row, m);
                              if (e.key === "Escape") setEditing(null);
                            }}
                            className="h-9 w-full bg-primary/10 px-2 text-right text-[11px] tabular-nums outline-none"
                            aria-label={`Valor de ${row.label} em ${m}`}
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => startEdit(row, m)}
                            title={list.length > 1 ? "Vários lançamentos neste mês" : undefined}
                            className={`h-9 w-full px-2 text-right text-[11px] font-semibold tabular-nums transition-colors hover:bg-muted/60 ${
                              done ? "text-muted-foreground line-through decoration-[1.5px]" : ""
                            } ${!list.length ? "text-muted-foreground/40" : ""}`}
                          >
                            {list.length ? brlShort(sum) : "—"}
                          </button>
                        )}
                      </td>
                    );
                  })}
                  <td className={`${lastColClass} ${padClass} border-t border-border/60 py-2 font-semibold`}>{brlShort(row.total)}</td>
                </tr>
                );
              })}

            </tbody>
          ))}

          {isAll && (
            <tfoot>
              <tr className="border-t border-border/60">
                <td className={`${firstColClass} ${surface} py-2 border-t border-border/60 text-[10px] font-semibold uppercase tracking-wide`}>
                  Saldo do mês
                </td>
                {footer.rows.map((r) => (
                  <td
                    key={r.m}
                    className={`${colClass} ${padClass} ${surface} border-t border-border/60 py-2 text-[11px] font-semibold ${r.net >= 0 ? "text-income" : "text-expense"}`}
                  >
                    {brlShort(r.net)}
                  </td>
                ))}
                <td className={`${lastColClass} ${padClass} ${surface} border-t border-border/60 py-2 text-[11px] font-semibold`}>
                  {brlShort(footer.totalIn - footer.totalOut)}
                </td>
              </tr>
              <tr>
                <td className={`${firstColClass} ${surface} py-2 text-[10px] font-semibold uppercase tracking-wide`}>
                  <span className="block">Patrimônio</span>
                  <span className="block text-[9px] font-medium normal-case tracking-normal text-muted-foreground">projetado</span>
                </td>
                {months.map((m, i) => {
                  const v = netWorth[i];
                  return (
                    <td
                      key={m}
                      className={`${colClass} ${padClass} ${surface} py-2 text-[11px] font-semibold tabular-nums ${
                        v === null ? "text-muted-foreground/40" : v < 0 ? "text-expense" : "text-foreground"
                      }`}
                    >
                      {v === null ? "—" : brlShort(v)}
                    </td>
                  );
                })}
                <td className={`${lastColClass} ${padClass} ${surface} py-2 text-[11px] font-semibold tabular-nums ${finalNetWorth < 0 ? "text-expense" : "text-foreground"}`}>
                  {brlShort(finalNetWorth)}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
        </div>
      </div>
      {rowEditing && (
        <TransactionSheet
          edit={rowEditing}
          open
          onOpenChange={(v) => !v && setRowEditing(null)}
        />
      )}
    </div>
  );
}

/**
 * Rótulo da linha com ações reveladas ao deslizar da direita para a esquerda.
 */
function RowLabel({
  actions,
  children,
  surface = "bg-card",
}: {
  actions: ReactNode;
  children: ReactNode;
  surface?: string;
}) {
  const WIDTH = 80;
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number; base: number } | null>(null);
  const axis = useRef<"none" | "x" | "y">("none");

  if (!actions) return <>{children}</>;

  return (
    <div className="group relative overflow-hidden">
      <div
        className="absolute inset-y-0 right-0 flex items-center justify-end gap-1 pr-1"
        style={{ width: WIDTH }}
        onClick={() => setOffset(0)}
      >
        {actions}
      </div>
      <div
        onPointerDown={(e) => {
          if (e.pointerType === "mouse") return;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            /* noop */
          }
          start.current = { x: e.clientX, y: e.clientY, base: offset };
          axis.current = "none";
          setDragging(true);
        }}
        onPointerMove={(e) => {
          if (!start.current) return;
          const dx = e.clientX - start.current.x;
          const dy = e.clientY - start.current.y;
          if (axis.current === "none") {
            if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
            // trava no eixo horizontal com folga: exige intenção clara de swipe lateral
            axis.current = Math.abs(dx) > Math.abs(dy) * 1.2 ? "x" : "y";
            if (axis.current === "y") {
              // gesto vertical: libera para a rolagem da página
              start.current = null;
              setDragging(false);
              return;
            }
          }
          if (axis.current !== "x") return;
          setOffset(Math.max(-WIDTH, Math.min(0, start.current.base + dx)));
        }}
        onPointerUp={() => {
          if (!start.current) return;
          const released = offset;
          const wasTap = axis.current === "none";
          start.current = null;
          setDragging(false);
          if (wasTap) {
            // toque simples: alterna os botões (facilita em telas pequenas)
            setOffset(released === 0 ? -WIDTH : 0);
            return;
          }
          setOffset(released < -WIDTH / 3 ? -WIDTH : 0);
        }}
        onPointerCancel={() => {
          if (!start.current) return;
          const released = offset;
          start.current = null;
          setDragging(false);
          // não zera no meio do gesto: encaixa no estado mais próximo
          setOffset(released < -WIDTH / 3 ? -WIDTH : 0);
        }}
        className={`relative ${surface} ${dragging ? "" : "transition-transform duration-200 ease-out"} sm:group-hover:-translate-x-[80px]`}
        style={{ transform: `translateX(${offset}px)`, touchAction: "pan-y" }}
      >
        {children}
      </div>
    </div>
  );
}

