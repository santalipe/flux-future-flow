import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { Check, ChevronDown, CreditCard, Pencil, Plus, Settings2, Trash2, X } from "lucide-react";
import { AppShell } from "@/components/finance/AppShell";
import { FilterDock, HomeDockRow } from "@/components/finance/FilterDock";
import { QuickAddTrigger } from "@/components/finance/QuickAddFab";
import { useFinance } from "@/lib/finance/store";
import { usePersistedState } from "@/lib/use-persisted-state";
import { categoryBreakdown, currentDateParts, effectivePendingTransactions, effectiveTransactions, horizonEndRel, monthLabelRel, relMonthOfISO } from "@/lib/finance/calc";
import { Switch } from "@/components/ui/switch";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useBrl } from "@/lib/finance/money";
import type { Category } from "@/lib/finance/types";
import { cardCategories, monthKey } from "@/lib/finance/cards";
import { cardCategoryRows, type CardCatMode } from "@/lib/finance/card-category-rows";
import { splitRelMonth } from "@/lib/finance/calc";
import { LongPressText } from "@/components/finance/LongPressText";
import { SmoothDisclosure } from "@/components/ui/smooth-disclosure";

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

  const breakdown = useMemo(
    () => categoryBreakdown(state, month === "all" ? null : month, showDone),
    [state, month, showDone],
  );
  const total = breakdown.reduce((s, c) => s + c.value, 0);

  // Detalhe: lançamentos que compõem cada categoria no período selecionado
  const items = useMemo(() => {
    const map = new Map<string, { description: string; amount: number; monthIdx: number; done?: boolean }[]>();
    const source = showDone ? effectiveTransactions(state) : effectivePendingTransactions(state);
    for (const t of source) {
      if (t.type !== "despesa") continue;
      const m = relMonthOfISO(t.date, now.year);
      if (m > horizonEndRel(now.year)) continue;
      if (month === "all" ? m < now.month : m !== month) continue;
      const key = t.categoryId ?? "cat-outros";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push({ description: t.description, amount: t.amount, monthIdx: m, done: t.done });
    }
    return map;
  }, [state, showDone, month, now.month, now.year]);

  const [open, setOpen] = useState<string | null>(null);
  const [view, setView] = usePersistedState<"vista" | "cartao">("ora.catView", "vista");
  const [cardMode, setCardMode] = usePersistedState<CardCatMode>(
    "ora.catCardMode", "usado", (v) => v === "usado" || v === "planejado",
  );
  const cards = useMemo(() => cardCategories(state), [state]);
  const [cardFilter, setCardFilter] = usePersistedState<string>("ora.catCardFilter", "all");
  const cardId = cards.some((c) => c.id === cardFilter) ? cardFilter : "all";

  // Cartão: categorias das faturas + "Sem categoria" fechando a conta
  const cardData = useMemo(() => {
    const keys = (month === "all" ? monthOptions : [month]).map((m) => { const p = splitRelMonth(now.year, m); return monthKey(p.year, p.month); });
    const base = cardCategoryRows(state, keys, cardMode, cardId);
    // "Sem categoria" por cartão: mesma conta do total, aberta por cartão.
    const noneByCard = (cardId === "all" ? cards : cards.filter((c) => c.id === cardId))
      .map((c) => {
        const d = cardCategoryRows(state, keys, cardMode, c.id);
        return { card: c, value: cardMode === "planejado" ? d.unassignedUsed : d.unassigned };
      })
      .filter((x) => x.value > 0)
      .sort((a, b) => b.value - a.value);
    return { ...base, noneByCard };
  }, [state, month, monthOptions, now.year, cardMode, cardId, cards]);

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
          <Switch checked={showDone} onCheckedChange={setShowDone} />
          Concluídos
        </label>
      </div>

      {view === "cartao" ? (
        <CardAnalysis data={cardData} label={month === "all" ? "todos os meses" : monthLabelRel(month, now.year, true)} brl={brl} mode={cardMode} setMode={setCardMode}
          cards={cards} cardId={cardId} setCardId={setCardFilter} />
      ) : (
      <section className="rounded-3xl border bg-card p-5 shadow-soft">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">Total de gastos</div>
            <div className="text-lg font-semibold tabular-nums text-expense">{brl(total)}</div>
          </div>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground text-right">
            {month === "all" ? "todos os meses" : monthLabelRel(month, now.year, true)}
          </div>
        </div>

        {breakdown.length === 0 ? (
          <div className="mt-4 text-sm text-muted-foreground">Sem despesas neste período.</div>
        ) : (
          <>
            <div className="mt-4 h-52">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={breakdown} dataKey="value" innerRadius="62%" outerRadius="96%" paddingAngle={4} cornerRadius={8} stroke="none" animationDuration={700} animationEasing="ease-out">
                    {breakdown.map((c, i) => (
                      <Cell key={i} fill={c.category?.color ?? "#94a3b8"} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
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
                      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto_2.5rem] items-center gap-3">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: cat?.color ?? "#94a3b8" }} />
                        <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium">
                          <LongPressText text={cat?.name ?? "Outros"} className="min-w-0 flex-1" />
                          {cat?.isCard && <CreditCard className="h-3 w-3 shrink-0 text-muted-foreground" />}
                        </span>
                        <span className="text-right text-sm font-semibold tabular-nums whitespace-nowrap">{brl(c.value)}</span>
                        <span className="text-right text-[11px] tabular-nums text-muted-foreground">{pct.toFixed(0)}%</span>
                      </div>
                      <div className="mt-1.5 ml-5 h-1 rounded-full bg-muted overflow-hidden">
                        <span className="block h-full rounded-full" style={{ width: `${pct}%`, background: cat?.color ?? "#94a3b8" }} />
                      </div>
                    </button>
                    <SmoothDisclosure open={expanded}>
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
                              <span className="flex min-w-0 flex-1 items-center gap-1">
                                <LongPressText text={d.description} className={`min-w-0 flex-1 ${d.done ? "text-muted-foreground line-through decoration-1" : ""}`} />
                                {d.done && <span className="shrink-0 text-income">· concluído</span>}
                              </span>
                              <span className="text-muted-foreground capitalize whitespace-nowrap">
                                {monthLabelRel(d.monthIdx, now.year)}
                              </span>
                              <span className="tabular-nums font-medium whitespace-nowrap">{brl(d.amount)}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </SmoothDisclosure>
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

function CardAnalysis({ data, label, brl, mode, setMode, cards, cardId, setCardId }: {
  data: ReturnType<typeof cardCategoryRows> & { noneByCard: { card: Category; value: number }[] };
  label: string; brl: (n: number) => string;
  mode: CardCatMode; setMode: (m: CardCatMode) => void;
  cards: Category[]; cardId: string; setCardId: (id: string) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const { rows, unassigned, unassignedUsed, unassignedFuture, total } = data;
  const chart = [
    ...rows.filter((r) => r.value > 0).map((r) => ({ id: r.cat.id, value: r.value, color: r.cat.color })),
    ...(unassignedUsed > 0 ? [{ id: "__none", value: unassignedUsed, color: "#94a3b8" }] : []),
    ...(unassignedFuture > 0 ? [{ id: "__future", value: unassignedFuture, color: "url(#fill-future)" }] : []),
  ];
  const pctOf = (v: number) => (total > 0 ? (v / total) * 100 : 0);
  return (
    <section className="rounded-3xl border bg-card p-5 shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">Cartão · {mode}</div>
          <div className="text-lg font-semibold tabular-nums text-expense">{brl(total)}</div>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <div className="flex rounded-full bg-muted p-0.5 text-[11px] font-medium" role="group" aria-label="Modo do cartão">
            {(["usado", "planejado"] as const).map((m) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}
                className={`press rounded-full px-3 py-1 capitalize ${mode === m ? "bg-card text-foreground shadow-soft" : "text-muted-foreground"}`}>
                {m}
              </button>
            ))}
          </div>
          <CardFilter cards={cards} value={cardId} onChange={setCardId} />
        </div>
      </div>
      {chart.length === 0 ? (
        <div className="mt-4 text-sm text-muted-foreground">Sem lançamentos de cartão neste período.</div>
      ) : (
        <>
          <div className="mt-4 h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <defs>
                  <pattern id="fill-future" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <rect width="6" height="6" fill="var(--future-fill-bg)" />
                    <rect width="3" height="6" fill="var(--future-fill)" />
                  </pattern>
                </defs>
                <Pie data={chart} dataKey="value" innerRadius="62%" outerRadius="96%" paddingAngle={4} cornerRadius={8} stroke="none" animationDuration={700} animationEasing="ease-out">
                  {chart.map((r) => (
                    <Cell key={r.id} fill={r.color} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="mt-3">
            {rows.map((r) => {
              const unplanned = r.planned <= 0;
              const pct = pctOf(r.value);
              const over = !unplanned && r.used > r.planned;
              const expanded = open === r.cat.id;
              return (
                <li key={r.cat.id}>
                  <button type="button" onClick={() => setOpen(expanded ? null : r.cat.id)} aria-expanded={expanded} className="w-full py-1 text-left">
                    <CardRowLine color={r.cat.color} name={r.cat.name} note={unplanned ? "sem planejamento" : undefined}
                      value={brl(r.value)} pct={pct} over={over} />
                  </button>
                  <SmoothDisclosure open={expanded}>
                    <div className="pb-3 pl-5 pr-1">
                      <ul className="space-y-1.5">
                        {r.entries.map((e) => (
                          <li key={e.id} className="flex items-center gap-2 text-xs">
                            <LongPressText text={e.description} className="min-w-0 flex-1" />
                            <span className="text-muted-foreground whitespace-nowrap">{e.status === "usado" ? "usado" : "planejado"}</span>
                            <span className="tabular-nums font-medium whitespace-nowrap text-right">{brl(e.amount)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </SmoothDisclosure>
                </li>
              );
            })}
            {(mode === "planejado" ? unassignedUsed : unassigned) > 0 && (
              <li>
                <button type="button" onClick={() => setOpen(open === "__none" ? null : "__none")} aria-expanded={open === "__none"} className="w-full py-1 text-left">
                  <CardRowLine color="#94a3b8" name="Sem categoria"
                    value={brl(mode === "planejado" ? unassignedUsed : unassigned)}
                    pct={pctOf(mode === "planejado" ? unassignedUsed : unassigned)} />
                </button>
                <SmoothDisclosure open={open === "__none"}>
                  <div className="pb-3 pl-5 pr-1">
                    <ul className="space-y-1.5">
                      {data.noneByCard.map(({ card, value }) => (
                        <li key={card.id} className="flex items-center gap-2 text-xs">
                          <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: card.color }} />
                          <LongPressText text={card.name} className="min-w-0 flex-1" />
                          <span className="tabular-nums font-medium whitespace-nowrap text-right">{brl(value)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </SmoothDisclosure>
              </li>
            )}
            {mode === "planejado" && unassignedFuture > 0 && (
              <li>
                <div className="py-1">
                  <CardRowLine color="#94a3b8" striped name="A gastar" value={brl(unassignedFuture)} pct={pctOf(unassignedFuture)} />
                </div>
              </li>
            )}
          </ul>
        </>
      )}
    </section>
  );
}

function CardRowLine({ color, name, note, value, pct, over, striped }: {
  color: string; name: string; note?: string; value: string; pct: number; over?: boolean; striped?: boolean;
}) {
  const fill = striped ? "repeating-linear-gradient(135deg, var(--future-fill) 0 3px, var(--future-fill-bg) 3px 6px)" : color;
  return (
    <>
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto_2.5rem] items-center gap-3">
        <span className="h-2.5 w-2.5 rounded-full" style={{ background: fill }} />
        <span className="flex min-w-0 items-baseline gap-1.5 whitespace-nowrap text-sm font-medium">
          <LongPressText text={name} className="min-w-0 flex-1" />
          {note && <span className="shrink-0 text-[10px] font-normal text-muted-foreground">{note}</span>}
        </span>
        <span className={`text-right text-sm font-semibold tabular-nums whitespace-nowrap ${over ? "text-expense" : ""}`}>{value}</span>
        <span className="text-right text-[11px] tabular-nums text-muted-foreground">{pct.toFixed(0)}%</span>
      </div>
      <div className="mt-1.5 ml-5 h-1 rounded-full bg-muted overflow-hidden">
        <span className="block h-full rounded-full" style={{ width: `${pct}%`, background: fill }} />
      </div>
    </>
  );
}

/** Filtro por cartão: botão discreto que abre a lista sem mexer no layout do card. */
function CardFilter({ cards, value, onChange }: {
  cards: Category[]; value: string; onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  if (cards.length < 2) return null;
  const current = cards.find((c) => c.id === value);
  const options = [
    { id: "all", name: "Todos os cartões", color: "" },
    ...cards.map((c) => ({ id: c.id, name: c.name, color: c.color })),
  ];
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        type="button"
        aria-label="Filtrar por cartão"
        className="press inline-flex max-w-[12rem] items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-[11px] font-medium"
      >
        {current
          ? <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: current.color }} />
          : <CreditCard className="h-3 w-3 shrink-0 text-muted-foreground" />}
        <span className="truncate">{current?.name ?? "Todos os cartões"}</span>
        <ChevronDown className={`h-3 w-3 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-56 p-1.5">
        <ul className="max-h-60 overflow-y-auto">
          {options.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                aria-pressed={value === o.id}
                onClick={() => { onChange(o.id); setOpen(false); }}
                className={`press flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium ${value === o.id ? "bg-muted" : ""}`}
              >
                {o.color
                  ? <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: o.color }} />
                  : <CreditCard className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
                <LongPressText text={o.name} className="min-w-0 flex-1" />
                {value === o.id && <Check className="h-3.5 w-3.5 shrink-0 text-income" />}
              </button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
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
          <LongPressText text={category.name} className="block w-full text-sm font-medium" />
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
