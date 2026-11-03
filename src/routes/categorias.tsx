import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { Check, CreditCard, Pencil, Plus, Settings2, Trash2, X } from "lucide-react";
import { AppShell } from "@/components/finance/AppShell";
import { FilterDock, HomeDockRow } from "@/components/finance/FilterDock";
import { QuickAddTrigger } from "@/components/finance/QuickAddFab";
import { useFinance } from "@/lib/finance/store";
import { usePersistedState } from "@/lib/use-persisted-state";
import { activeTransactions, categoryBreakdown, currentDateParts, horizonEndRel, monthLabelRel, relMonthOfISO } from "@/lib/finance/calc";
import { Switch } from "@/components/ui/switch";
import { useBrl } from "@/lib/finance/money";
import type { CardEntry, Category } from "@/lib/finance/types";
import { monthKey } from "@/lib/finance/cards";
import { splitRelMonth } from "@/lib/finance/calc";

export const Route = createFileRoute("/categorias")({
  head: () => ({
    meta: [
      { title: "Categorias · Ora" },
      { name: "description", content: "Detalhamento dos gastos por categoria, com criação e edição de categorias e cartões." },
      { property: "og:title", content: "Categorias · Ora" },
      { property: "og:description", content: "Detalhamento dos gastos por categoria, com criação e edição de categorias e cartões." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CategoriasPage,
});

const palette = ["#22c55e", "#0ea5e9", "#5b6cff", "#ef4444", "#f59e0b", "#a855f7", "#14b8a6", "#94a3b8"];

function CategoriasPage() {
  const state = useFinance();
  const brl = useBrl();
  const { addCategory, updateCategory, removeCategory } = state;
  const now = useMemo(() => currentDateParts(), []);
  const [month, setMonth] = usePersistedState<number | "all">(
    "ora.catMonth",
    now.month,
    (v) => v === "all" || (typeof v === "number" && v >= now.month && v <= horizonEndRel(now.year)),
  );
  const [managing, setManaging] = useState(false);
  const [showDone, setShowDone] = usePersistedState("ora.catShowDone", false);

  const monthOptions = useMemo(
    () => {
      const end = horizonEndRel(now.year);
      return Array.from({ length: Math.max(1, end - now.month + 1) }, (_, i) => now.month + i);
    },
    [now.month, now.year],
  );

  const visibleState = useMemo(
    () => (showDone ? state : { ...state, transactions: state.transactions.filter((t) => !t.done) }),
    [state, showDone],
  );

  const breakdown = useMemo(
    () => categoryBreakdown(visibleState, month === "all" ? null : month),
    [visibleState, month],
  );
  const total = breakdown.reduce((s, c) => s + c.value, 0);

  // Detalhe: lançamentos que compõem cada categoria no período selecionado
  const items = useMemo(() => {
    const map = new Map<string, { description: string; amount: number; monthIdx: number; done?: boolean }[]>();
    for (const t of activeTransactions(visibleState)) {
      if (t.type !== "despesa") continue;
      const m = relMonthOfISO(t.date, now.year);
      if (m > horizonEndRel(now.year)) continue;
      if (month === "all" ? m < now.month : m !== month) continue;
      const key = t.categoryId ?? "cat-outros";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push({ description: t.description, amount: t.amount, monthIdx: m, done: t.done });
    }
    return map;
  }, [visibleState, month, now.month, now.year]);

  const [open, setOpen] = useState<string | null>(null);
  const [view, setView] = usePersistedState<"vista" | "cartao">("ora.catView", "vista");

  // Cartão: planejado x usado por categoria nos lançamentos de fatura
  const cardRows = useMemo(() => {
    const keys = new Set(
      (month === "all" ? monthOptions : [month]).map((m) => { const p = splitRelMonth(now.year, m); return monthKey(p.year, p.month); }),
    );
    const map = new Map<string, { cat: Category; planned: number; used: number; entries: CardEntry[] }>();
    for (const e of state.cardEntries) {
      if (!keys.has(e.month) || !e.categoryId) continue;
      const cat = state.categories.find((c) => c.id === e.categoryId);
      if (!cat || cat.isCard) continue;
      const r = map.get(cat.id) ?? { cat, planned: 0, used: 0, entries: [] as CardEntry[] };
      if (e.status === "usado") r.used += e.amount; else r.planned += e.amount;
      r.entries.push(e);
      map.set(cat.id, r);
    }
    for (const r of map.values()) r.entries.sort((a, b) => b.amount - a.amount);
    return [...map.values()].sort((a, b) => Math.max(b.planned, b.used) - Math.max(a.planned, a.used));
  }, [state.cardEntries, state.categories, month, monthOptions, now.year]);

  return (
    <AppShell title="Categorias" subtitle="Gastos detalhados">

      <div className="flex items-center justify-between gap-3 rounded-2xl border bg-card px-4 py-2.5 shadow-soft">
        <div className="flex rounded-full bg-muted p-0.5 text-[11px] font-medium">
          {(["vista", "cartao"] as const).map((v) => (
            <button key={v} type="button" onClick={() => setView(v)}
              className={`press rounded-full px-3 py-1 ${view === v ? "bg-card text-foreground shadow-soft" : "text-muted-foreground"}`}>
              {v === "vista" ? "À vista" : "Cartão"}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-[11px] font-medium text-muted-foreground">
          <Switch checked={showDone} onCheckedChange={setShowDone} aria-label="Exibir concluídos" />
          Concluídos
        </label>
      </div>

      {view === "cartao" ? (
        <CardAnalysis rows={cardRows} label={month === "all" ? "todos os meses" : monthLabelRel(month, now.year, true)} brl={brl} />
      ) : (
      <section className="rounded-3xl border bg-card p-5 shadow-soft">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">Total de gastos</div>
            <div className="text-2xl font-semibold tabular-nums text-expense">{brl(total)}</div>
          </div>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground text-right">
            {month === "all" ? "todos os meses" : monthLabelRel(month, now.year, true)}
          </div>
        </div>

        {breakdown.length === 0 ? (
          <div className="mt-4 text-sm text-muted-foreground">Sem despesas neste período.</div>
        ) : (
          <>
            <div className="mt-4 flex items-center gap-4">
              <div className="h-32 w-32 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={breakdown} dataKey="value" innerRadius="62%" outerRadius="92%" paddingAngle={4} cornerRadius={8} stroke="none" animationDuration={700} animationEasing="ease-out">
                      {breakdown.map((c, i) => (
                        <Cell key={i} fill={c.category?.color ?? "#94a3b8"} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="flex-1 space-y-2 min-w-0">
                {breakdown.slice(0, 6).map((c) => (
                  <li key={c.id} className="flex items-center gap-2 text-xs font-medium">
                    <span className="h-2 w-2 rounded-full shrink-0" style={{ background: c.category?.color ?? "#94a3b8" }} />
                    <span className="truncate">{c.category?.name ?? "Outros"}</span>
                  </li>
                ))}
              </ul>
            </div>

            <ul className="mt-3">
              {breakdown.map((c) => {
                const cat = c.category;
                const pct = total > 0 ? (c.value / total) * 100 : 0;
                const detail = items.get(c.id) ?? [];
                const expanded = open === c.id;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => setOpen(expanded ? null : c.id)}
                      className="w-full py-1 text-left"
                      aria-expanded={expanded}
                    >
                      <div className="flex items-center gap-3">
                        <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: cat?.color ?? "#94a3b8" }} />
                        <span className="text-sm font-medium truncate flex-1 min-w-0">
                          {cat?.name ?? "Outros"}
                          {cat?.isCard && <CreditCard className="inline ml-1.5 h-3 w-3 text-muted-foreground align-[-1px]" />}
                        </span>
                        <span className="text-sm font-semibold tabular-nums whitespace-nowrap">{brl(c.value)}</span>
                        <span className="w-10 text-right text-[11px] tabular-nums text-muted-foreground">{pct.toFixed(0)}%</span>
                      </div>
                      <div className="mt-1.5 ml-5 h-1 rounded-full bg-muted overflow-hidden">
                        <span className="block h-full rounded-full" style={{ width: `${pct}%`, background: cat?.color ?? "#94a3b8" }} />
                      </div>
                    </button>
                    {expanded && (
                      <div className="pb-3 pl-5 pr-1">
                        {cat?.isCard && (
                          <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
                            <span>Valor definido pelas faturas do cartão.</span>
                            <Link to="/cartoes" className="press font-medium text-foreground underline">editar faturas</Link>
                          </div>
                        )}
                        <ul className="space-y-1.5">
                          {detail.length === 0 && (
                            <li className="text-xs text-muted-foreground">Sem lançamentos.</li>
                          )}
                          {detail.map((d, i) => (
                            <li key={i} className="flex items-center gap-2 text-xs">
                              <span className={`truncate flex-1 min-w-0 ${d.done ? "text-muted-foreground line-through decoration-1" : ""}`}>
                                {d.description}
                                {d.done && <span className="ml-1 text-income no-underline">· concluído</span>}
                              </span>
                              <span className="text-muted-foreground capitalize whitespace-nowrap">
                                {monthLabelRel(d.monthIdx, now.year)}
                              </span>
                              <span className="tabular-nums font-medium whitespace-nowrap">{brl(d.amount)}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
      )}

      <div className="pt-1">
        <button
          onClick={() => setManaging((v) => !v)}
          className={`press inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
            managing ? "bg-foreground text-background border-foreground" : "bg-card text-foreground"
          }`}
        >
          <Settings2 className="h-3.5 w-3.5" />
          {managing ? "concluir" : "gerenciar categorias"}
        </button>
      </div>

      {managing && (
        <ManageCategories
          categories={state.categories}
          onUpdate={updateCategory}
          onDelete={removeCategory}
          onCreate={addCategory}
        />
      )}
      <FilterDock>
        <HomeDockRow>
          <QuickAddTrigger dock />
          {monthOptions.map((m) => (
            <button
              key={m}
              onClick={() => setMonth(m)}
              className={`press h-10 shrink-0 rounded-full border px-4 text-xs font-medium capitalize transition-all ${
                month === m ? "bg-foreground text-background border-transparent" : "bg-card text-muted-foreground"
              }`}
            >
              {monthLabelRel(m, now.year)}
            </button>
          ))}
          <button
            onClick={() => setMonth("all")}
            className={`press h-10 shrink-0 rounded-full border px-4 text-xs font-medium transition-all ${
              month === "all" ? "bg-foreground text-background border-transparent" : "bg-card text-muted-foreground"
            }`}
          >
            todos
          </button>
        </HomeDockRow>
      </FilterDock>
    </AppShell>
  );
}

function CardAnalysis({ rows, label, brl }: {
  rows: { cat: Category; planned: number; used: number; entries: CardEntry[] }[];
  label: string; brl: (n: number) => string;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const used = rows.reduce((s, r) => s + r.used, 0);
  const planned = rows.reduce((s, r) => s + r.planned, 0);
  const chart = rows.filter((r) => r.used > 0);
  return (
    <section className="rounded-3xl border bg-card p-5 shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">Cartão · usado</div>
          <div className="text-2xl font-semibold tabular-nums text-expense">{brl(used)}</div>
          <div className="text-[11px] text-muted-foreground tabular-nums">de {brl(planned)} planejados</div>
        </div>
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground text-right">{label}</div>
      </div>
      {rows.length === 0 ? (
        <div className="mt-4 text-sm text-muted-foreground">Sem lançamentos de cartão neste período.</div>
      ) : (
        <>
          {chart.length > 0 && (
            <div className="mt-4 flex items-center gap-4">
              <div className="h-32 w-32 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={chart} dataKey="used" innerRadius="62%" outerRadius="92%" paddingAngle={4} cornerRadius={8} stroke="none" animationDuration={700} animationEasing="ease-out">
                      {chart.map((r) => (
                        <Cell key={r.cat.id} fill={r.cat.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="flex-1 space-y-2 min-w-0">
                {chart.slice(0, 6).map((r) => (
                  <li key={r.cat.id} className="flex items-center gap-2 text-xs font-medium">
                    <span className="h-2 w-2 rounded-full shrink-0" style={{ background: r.cat.color }} />
                    <span className="truncate">{r.cat.name}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <ul className="mt-3">
            {rows.map((r) => {
              const color = r.cat.color;
              const unplanned = r.planned <= 0;
              const pct = used > 0 ? (r.used / used) * 100 : 0;
              const over = !unplanned && r.used > r.planned;
              const expanded = open === r.cat.id;
              return (
                <li key={r.cat.id} className={unplanned ? "opacity-60" : ""}>
                  <button
                    type="button"
                    onClick={() => setOpen(expanded ? null : r.cat.id)}
                    aria-expanded={expanded}
                    className="w-full py-1 text-left"
                  >
                    <div className="flex items-center gap-3">
                      <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: color }} />
                      <span className="text-sm font-medium truncate flex-1 min-w-0">
                        {r.cat.name}
                        {unplanned && <span className="ml-1.5 text-[10px] font-normal text-muted-foreground">sem planejamento</span>}
                      </span>
                      <span className={`text-sm font-semibold tabular-nums whitespace-nowrap ${over ? "text-expense" : ""}`}>{brl(r.used)}</span>
                      {r.used > 0 && <span className="w-10 text-right text-[11px] tabular-nums text-muted-foreground">{pct.toFixed(0)}%</span>}
                    </div>
                    <div className="mt-1.5 ml-5 h-1 rounded-full bg-muted overflow-hidden">
                      <span className="block h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
                    </div>
                  </button>
                  {expanded && (
                    <div className="pb-3 pl-5 pr-1">
                      <ul className="space-y-1.5">
                        {r.entries.length === 0 && (
                          <li className="text-xs text-muted-foreground">Sem lançamentos.</li>
                        )}
                        {r.entries.map((e) => (
                          <li key={e.id} className="flex items-center gap-2 text-xs">
                            <span className="truncate flex-1 min-w-0">{e.description}</span>
                            <span className="text-muted-foreground whitespace-nowrap">{e.status === "usado" ? "usado" : "planejado"}</span>
                            <span className="tabular-nums font-medium whitespace-nowrap">{brl(e.amount)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

function ManageCategories({
  categories, onUpdate, onDelete, onCreate,
}: {
  categories: Category[];
  onUpdate: (id: string, patch: Partial<Category>) => void;
  onDelete: (id: string) => void;
  onCreate: (c: Omit<Category, "id">) => void;
}) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<Category["kind"]>("despesa");
  const [isCard, setIsCard] = useState(false);

  return (
    <section className="rounded-3xl border bg-card shadow-soft overflow-hidden">
      <header className="px-4 py-3 bg-muted/40 text-sm font-semibold">Categorias</header>
      <ul className="divide-y">
        {categories.map((c) => (
          <CategoryRow key={c.id} category={c} onUpdate={onUpdate} onDelete={onDelete} />
        ))}
      </ul>
      <div className="border-t p-3 space-y-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nova categoria (ex.: Mercado)"
          className="w-full rounded-lg border bg-background px-2 py-1.5 text-sm focus:outline-none"
        />
        <div className="flex items-center gap-2">
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as Category["kind"])}
            className="h-9 rounded-lg border bg-background px-2 text-xs"
          >
            <option value="despesa">Despesa</option>
            <option value="receita">Receita</option>
            <option value="both">Ambos</option>
          </select>
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={isCard}
              onChange={(e) => { setIsCard(e.target.checked); if (e.target.checked) setKind("despesa"); }}
            />
            cartão de crédito
          </label>
          <button
            onClick={() => {
              const n = name.trim();
              if (!n) return;
              const color = palette[categories.length % palette.length];
              onCreate({ name: n, kind: isCard ? "despesa" : kind, color, isCard: isCard || undefined });
              setName(""); setIsCard(false);
            }}
            className="press ml-auto inline-flex items-center gap-1 rounded-full bg-foreground text-background px-3 py-1.5 text-xs font-medium"
          >
            <Plus className="h-3.5 w-3.5" /> criar
          </button>
        </div>
        <p className="text-[11px] text-muted-foreground">
          Categorias de cartão têm o valor calculado pelas faturas lançadas em Faturas.
        </p>
      </div>
    </section>
  );
}

function CategoryRow({
  category, onUpdate, onDelete,
}: {
  category: Category;
  onUpdate: (id: string, patch: Partial<Category>) => void;
  onDelete: (id: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(category.name);

  function commit() {
    const n = name.trim();
    if (n && n !== category.name) onUpdate(category.id, { name: n });
    setEditing(false);
  }

  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <label className="relative h-6 w-6 rounded-full shrink-0 cursor-pointer ring-1 ring-black/10" style={{ background: category.color }} aria-label="Cor da categoria">
        <input type="color" value={category.color} onChange={(e) => onUpdate(category.id, { color: e.target.value })} className="sr-only" />
      </label>
      {editing ? (
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && commit()}
          className="flex-1 min-w-0 rounded-lg border bg-background px-2 py-1.5 text-sm focus:outline-none"
        />
      ) : (
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium truncate">{category.name}</div>
          <div className="text-[11px] text-muted-foreground">
            {category.isCard ? "cartão · valor pelas faturas" : category.kind === "both" ? "receita e despesa" : category.kind}
          </div>
        </div>
      )}
      {editing ? (
        <>
          <button onClick={commit} className="h-8 w-8 grid place-items-center rounded-full hover:bg-muted" aria-label="Salvar">
            <Check className="h-4 w-4 text-income" />
          </button>
          <button onClick={() => { setName(category.name); setEditing(false); }} className="h-8 w-8 grid place-items-center rounded-full hover:bg-muted" aria-label="Cancelar">
            <X className="h-4 w-4 text-muted-foreground" />
          </button>
        </>
      ) : (
        <>
          <button onClick={() => setEditing(true)} className="h-8 w-8 grid place-items-center rounded-full hover:bg-muted" aria-label="Renomear">
            <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
          </button>
          <button
            onClick={() => {
              if (confirm(`Excluir "${category.name}"? Os lançamentos dessa categoria serão removidos.`)) onDelete(category.id);
            }}
            className="h-8 w-8 grid place-items-center rounded-full hover:bg-expense-soft"
            aria-label="Excluir"
          >
            <Trash2 className="h-3.5 w-3.5 text-expense" />
          </button>
        </>
      )}
    </li>
  );
}
