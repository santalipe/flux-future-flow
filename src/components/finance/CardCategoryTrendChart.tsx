import { useMemo, useState } from "react";
import { Bar, Cell, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Check, ChevronDown } from "lucide-react";
import { useFinance } from "@/lib/finance/store";
import { useBrl, useCompactBrl } from "@/lib/finance/money";
import { cardCategories, currentMonthKey, monthKey } from "@/lib/finance/cards";
import { HORIZON_END_YEAR } from "@/lib/finance/calc";
import { cardCategoryTrend, NO_PLAN_ID } from "@/lib/finance/card-category-trend";
import { displayColor, useIsDark } from "@/lib/finance/display-color";
import { usePersistedState } from "@/lib/use-persisted-state";

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const label = (key: string, baseYear: number) => {
  const y = Number(key.slice(0, 4));
  const m = MONTHS[Number(key.slice(5, 7)) - 1];
  return y === baseYear ? m : `${m} ${String(y).slice(2)}`;
};

function allMonthKeys(entryMonths: string[], current: string) {
  const start = [current, ...entryMonths].sort()[0];
  let y = Number(start.slice(0, 4));
  let m = Number(start.slice(5, 7)) - 1;
  const out: string[] = [];
  while (y < HORIZON_END_YEAR || (y === HORIZON_END_YEAR && m <= 11)) {
    out.push(monthKey(y, m));
    m++; if (m > 11) { m = 0; y++; }
  }
  return out;
}

type Menu = "cat" | "card" | "month" | null;

/** Evolução mensal de cada categoria do cartão: linhas por categoria + barras do total das faturas. */
export function CardCategoryTrendChart() {
  const state = useFinance();
  const brl = useBrl();
  const compact = useCompactBrl();
  const dark = useIsDark();
  const cards = cardCategories(state);
  const current = currentMonthKey();
  const baseYear = Number(current.slice(0, 4));
  const allKeys = useMemo(() => allMonthKeys(state.cardEntries.map((e) => e.month), current), [state.cardEntries, current]);

  const [cardId, setCardId] = usePersistedState<string>("ora.trend.card", "all");
  const [hiddenCats, setHiddenCats] = usePersistedState<string[]>("ora.trend.hiddenCats", []);
  const [hiddenMonths, setHiddenMonths] = usePersistedState<string[]>("ora.trend.hiddenMonths", []);
  const [menu, setMenu] = useState<Menu>(null);
  const [focus, setFocus] = useState<string | null>(null);

  const validCard = cardId === "all" || cards.some((c) => c.id === cardId) ? cardId : "all";
  const months = allKeys.filter((k) => !hiddenMonths.includes(k));
  const { series, points } = useMemo(
    () => cardCategoryTrend(state, months.length ? months : [current], current, validCard),
    [state, months.join(), current, validCard],
  );
  const noPlanColor = "var(--muted-foreground)";
  const colorOf = (id: string, c: string) => (id === NO_PLAN_ID ? noPlanColor : displayColor(c, dark));
  const visible = series.filter((s) => !hiddenCats.includes(s.id));
  const rows = points.map((p) => ({ label: label(p.key, baseYear), key: p.key, past: p.past, total: p.total, ...p.values }));
  const lineMax = Math.max(1, ...points.flatMap((p) => visible.map((s) => p.values[s.id] ?? 0)));
  const barMax = Math.max(1, ...points.map((p) => p.total));
  const top = Math.max(lineMax, barMax) * 1.12;

  const sum = (fn: (p: (typeof points)[number]) => number) => points.reduce((t, p) => t + fn(p), 0);
  const totalAll = sum((p) => p.total);
  const avg = points.length ? totalAll / points.length : 0;
  const peak = points.reduce((a, p) => (p.total > (a?.total ?? -1) ? p : a), points[0]);

  const toggle = (list: string[], set: (v: string[]) => void, id: string) =>
    set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  const chip = "press inline-flex h-7 items-center gap-1 rounded-full border border-border bg-card/60 px-3 text-[11px] font-medium text-muted-foreground";
  const kpiBox = "flex min-w-0 flex-1 flex-col gap-1 rounded-2xl border border-border/60 bg-card/60 px-3 py-2";
  const kpiLabel = "truncate text-[9px] font-semibold uppercase tracking-[0.14em] text-muted-foreground";
  const kpiValue = "truncate text-sm font-bold leading-none tabular-nums";
  const cardName = validCard === "all" ? "Todos os cartões" : cards.find((c) => c.id === validCard)?.name ?? "";

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col gap-3">
      <div className="flex shrink-0 items-stretch gap-2 pr-12 pl-1 animate-in fade-in slide-in-from-top-2 duration-500">
        <div className={kpiBox}><div className={kpiLabel}>Total faturas</div><div className={kpiValue}>{brl(totalAll)}</div></div>
        <div className={kpiBox}><div className={kpiLabel}>Média mensal</div><div className={kpiValue}>{brl(avg)}</div></div>
        <div className={kpiBox}><div className={kpiLabel}>Maior mês</div><div className={kpiValue}>{peak ? `${label(peak.key, baseYear)} · ${compact(peak.total)}` : "—"}</div></div>
      </div>

      <div className="relative flex shrink-0 flex-wrap items-center gap-1.5 pl-1">
        <button type="button" className={chip} onClick={() => setMenu(menu === "card" ? null : "card")}>
          {cardName} <ChevronDown className="h-3 w-3" />
        </button>
        <button type="button" className={chip} onClick={() => setMenu(menu === "cat" ? null : "cat")}>
          Categorias {hiddenCats.length > 0 && `· ${visible.length}/${series.length}`} <ChevronDown className="h-3 w-3" />
        </button>
        <button type="button" className={chip} onClick={() => setMenu(menu === "month" ? null : "month")}>
          Meses {hiddenMonths.length > 0 && `· ${months.length}/${allKeys.length}`} <ChevronDown className="h-3 w-3" />
        </button>
        <div className="ml-2 flex min-w-0 flex-1 items-center gap-3 overflow-x-auto no-scrollbar text-[10px] text-muted-foreground">
          {visible.map((s) => (
            <button key={s.id} type="button" onClick={() => setFocus(focus === s.id ? null : s.id)}
              className={`press flex shrink-0 items-center gap-1 transition-opacity ${focus && focus !== s.id ? "opacity-40" : ""}`}>
              <span className="h-[3px] w-3 rounded-full" style={{ background: colorOf(s.id, s.color) }} />
              {s.name}
            </button>
          ))}
        </div>

        {menu && (
          <>
            <button type="button" aria-label="Fechar" className="fixed inset-0 z-20 cursor-default" onClick={() => setMenu(null)} />
            <div className="absolute left-1 top-9 z-30 max-h-56 w-56 overflow-y-auto rounded-2xl border bg-popover/95 p-1.5 text-xs shadow-lg backdrop-blur animate-in fade-in zoom-in-95">
              {menu === "card" && [{ id: "all", name: "Todos os cartões", color: "" }, ...cards].map((c) => (
                <MenuItem key={c.id} on={validCard === c.id} color={c.color || undefined} onClick={() => { setCardId(c.id); setMenu(null); }}>{c.name}</MenuItem>
              ))}
              {menu === "cat" && (
                <>
                  <MenuItem on={hiddenCats.length === 0} onClick={() => setHiddenCats(hiddenCats.length ? [] : series.map((s) => s.id))}>Todas</MenuItem>
                  {series.map((s) => (
                    <MenuItem key={s.id} on={!hiddenCats.includes(s.id)} color={colorOf(s.id, s.color)} onClick={() => toggle(hiddenCats, setHiddenCats, s.id)}>{s.name}</MenuItem>
                  ))}
                </>
              )}
              {menu === "month" && (
                <>
                  <MenuItem on={hiddenMonths.length === 0} onClick={() => setHiddenMonths([])}>Todos</MenuItem>
                  <MenuItem on={false} onClick={() => setHiddenMonths(allKeys.filter((k) => k < current))}>Só a partir de agora</MenuItem>
                  {allKeys.map((k) => (
                    <MenuItem key={k} on={!hiddenMonths.includes(k)} onClick={() => toggle(hiddenMonths, setHiddenMonths, k)}>
                      <span className="capitalize">{label(k, baseYear)}</span>{k < current && <span className="ml-1 text-muted-foreground">· passado</span>}
                    </MenuItem>
                  ))}
                </>
              )}
            </div>
          </>
        )}
      </div>

      <div className="relative min-h-0 flex-1 rounded-3xl border border-border/60 bg-card/60 p-2 pt-4 shadow-sm animate-in fade-in zoom-in-95 duration-700">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 12, right: 18, bottom: 4, left: 18 }}>
            <XAxis dataKey="label" axisLine={false} tickLine={false} interval={0}
              tick={{ fill: "var(--muted-foreground)", fontSize: 10, fontWeight: 600 }} />
            <YAxis hide domain={[0, top]} />
            <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.5, radius: 12 } as object}
              wrapperStyle={{ outline: "none", zIndex: 30 }}
              content={<TrendTooltip series={visible} colorOf={colorOf} />} />
            <Bar dataKey="total" radius={[8, 8, 3, 3]} barSize={22} animationDuration={900}>
              {rows.map((r, i) => (
                <Cell key={i} fill="var(--hero-expense)" fillOpacity={r.key === current ? 0.3 : r.past ? 0.1 : 0.17} />
              ))}
            </Bar>
            {visible.map((s) => {
              const c = colorOf(s.id, s.color);
              const dim = focus && focus !== s.id;
              return (
                <Line key={s.id} type="monotone" dataKey={s.id} stroke={c}
                  strokeWidth={focus === s.id ? 3.5 : 2.25} strokeOpacity={dim ? 0.15 : 1}
                  strokeDasharray={s.id === NO_PLAN_ID ? "5 4" : undefined}
                  dot={dim ? false : { r: 2.5, fill: c, stroke: "var(--card)", strokeWidth: 1.5 }}
                  activeDot={{ r: 5, stroke: "var(--card)", strokeWidth: 2, fill: c }}
                  animationDuration={1100} animationEasing="ease-out" />
              );
            })}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function MenuItem({ on, color, onClick, children }: { on: boolean; color?: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="press flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-muted/60">
      <span className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border ${on ? "border-transparent bg-foreground text-background" : "border-border"}`}>
        {on && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
      </span>
      {color && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />}
      <span className="min-w-0 flex-1 truncate">{children}</span>
    </button>
  );
}

function TrendTooltip({ active, payload, series, colorOf }: {
  active?: boolean;
  payload?: Array<{ payload?: Record<string, number | string | boolean> }>;
  series: { id: string; name: string; color: string }[];
  colorOf: (id: string, c: string) => string;
}) {
  const brl = useBrl();
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  const list = series.map((s) => ({ ...s, v: Number(row[s.id] ?? 0) })).filter((s) => s.v > 0).sort((a, b) => b.v - a.v);
  return (
    <div className="min-w-[200px] space-y-1 rounded-2xl border bg-popover/95 px-3 py-2 text-xs text-popover-foreground shadow-lg backdrop-blur">
      <div className="mb-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        <span>{String(row.label)}</span><span className="normal-case tracking-normal">{row.past ? "usado" : "planejado"}</span>
      </div>
      <div className="flex justify-between gap-4 font-semibold"><span>Fatura</span><span className="tabular-nums">{brl(Number(row.total))}</span></div>
      {list.map((s) => (
        <div key={s.id} className="flex items-center justify-between gap-4">
          <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
            <span className="h-[3px] w-3 shrink-0 rounded-full" style={{ background: colorOf(s.id, s.color) }} />
            <span className="truncate">{s.name}</span>
          </span>
          <span className="tabular-nums">{brl(s.v)}</span>
        </div>
      ))}
    </div>
  );
}
