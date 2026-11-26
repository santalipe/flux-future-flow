import { useCallback, useEffect, useMemo, useState } from "react";
import { Bar, Cell, ComposedChart, LabelList, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Camera, Check, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { invoiceSnapshotTotal, takeInvoiceSnapshot, type InvoiceSnapshot } from "@/lib/finance/invoice-snapshot";
import { useFinance } from "@/lib/finance/store";
import { useBrl } from "@/lib/finance/money";
import { usePrivacy } from "@/lib/finance/privacy";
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

type Menu = "cat" | "card" | "month" | "future" | null;

/** Evolução mensal de cada categoria do cartão: linhas por categoria + barras do total das faturas. */
export function CardCategoryTrendChart() {
  const state = useFinance();
  const brl = useBrl();
  const [snap, setSnap] = useState<InvoiceSnapshot | null>(null);
  const [showDiff, setShowDiff] = useState(false);
  const snapKey = `ora:invoice-snapshot:${state.workspaceId}`;
  useEffect(() => {
    setSnap(null);
    setShowDiff(false);
    if (!state.workspaceId) return;
    try {
      const raw = localStorage.getItem(snapKey);
      if (raw) {
        const saved = JSON.parse(raw) as InvoiceSnapshot;
        if (saved.takenAt && saved.totals && Array.isArray(saved.cards)) setSnap(saved);
      }
    } catch { /* storage indisponível */ }
  }, [snapKey, state.workspaceId]);
  const { privacy } = usePrivacy();
  const barFmt = useCallback((v: number) => (privacy ? "•••" : compactOne(v)), [privacy]);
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

  const [futureSel, setFutureSel] = usePersistedState<string[] | null>("ora.trend.futureMonths", null);
  const futureMonths = futureSel ?? [];
  const validCard = cardId === "all" || cards.some((c) => c.id === cardId) ? cardId : "all";
  const months = allKeys.filter((k) => !hiddenMonths.includes(k));
  const { series, points } = useMemo(
    () => cardCategoryTrend(state, months.length ? months : [current], current, validCard, futureMonths),
    [state, months.join(), current, validCard, futureMonths.join()],
  );
  const noPlanColor = "var(--muted-foreground)";
  const colorOf = (id: string, c: string) => (id === NO_PLAN_ID ? noPlanColor : displayColor(c, dark));
  const visible = series.filter((s) => !hiddenCats.includes(s.id));
  const rows = points.map((p) => ({ label: label(p.key, baseYear), key: p.key, past: p.past, total: p.total, ...p.values,
    foto: snap ? invoiceSnapshotTotal(snap, p.key, validCard) : null,
  }));
  const takePhoto = () => {
    const photo = takeInvoiceSnapshot(state, allKeys, new Date().toISOString());
    setSnap(photo);
    try { localStorage.setItem(snapKey, JSON.stringify(photo)); } catch { /* storage indisponível */ }
  };
  const snapLabel = snap ? new Date(snap.takenAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : null;
  const comparison = rows.filter((r) => r.foto != null);
  const difference = comparison.reduce((sum, r) => sum + r.total - (r.foto ?? 0), 0);
  const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${brl(Math.abs(v))}`;
  // Linhas exibidas: o foco pela legenda isola uma categoria.
  const focused = focus && visible.some((s) => s.id === focus) ? focus : null;
  const shown = focused ? visible.filter((s) => s.id === focused) : visible;
  // Filtrar categorias (ocultar na legenda ou focar uma) tira as barras do total das faturas.
  const showBars = hiddenCats.length === 0 && !focused;
  // Com até 3 categorias selecionadas, cada ponto da linha mostra o próprio valor.
  const lineLabels = shown.length <= 3;
  const barMax = Math.max(1, ...rows.flatMap((p) => [p.total, p.foto ?? 0]));
  const barTop = barMax * 1.12;
  // Eixo das linhas independente das barras: a maior linha encosta no topo das barras;
  // com 1–3 linhas, ou sem barras, o intervalo é centralizado entre o menor e o maior valor visível.
  const lineVals = points.flatMap((p) => shown.map((s) => p.values[s.id] ?? 0));
  const lMax = Math.max(0, ...lineVals);
  const lMin = Math.min(lMax, ...lineVals);
  let lineDomain: [number, number];
  if (shown.length <= 3 || !showBars) {
    // Poucas linhas: o intervalo visível fica no terço central, com folga simétrica.
    const span = lMax - lMin;
    const pad = Math.max(span * 0.75, lMax * 0.35, 1);
    lineDomain = [lMin - pad, lMax + pad];
  } else {
    lineDomain = [0, Math.max(1, lMax) * (barTop / barMax) * 1.04];
  }

  const toggle = (list: string[], set: (v: string[]) => void, id: string) =>
    set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  const chip = "press inline-flex h-7 items-center gap-1 rounded-full border border-border bg-card/60 px-3 text-[11px] font-medium text-muted-foreground";
  const cardName = validCard === "all" ? "Todos os cartões" : cards.find((c) => c.id === validCard)?.name ?? "";

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col gap-3">
      {showDiff && snap && (
        <div className="absolute inset-0 z-40 flex min-h-0 flex-col gap-3 rounded-2xl bg-background p-3 animate-in fade-in duration-200">
          <div className="flex shrink-0 items-center justify-between gap-2">
            <div className="min-w-0 text-xs">
              <div className="font-semibold">Atual vs. foto · {signed(difference)}</div>
              <div className="truncate text-[10px] text-muted-foreground">{cardName} · foto {snapLabel}</div>
            </div>
            <Button variant="ghost" size="icon" aria-label="Fechar comparação das faturas" onClick={() => setShowDiff(false)}><X /></Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="grid grid-cols-4 gap-2 border-b pb-2 text-[10px] text-muted-foreground">
              <span>Mês</span><span className="text-right">Foto</span><span className="text-right">Atual</span><span className="text-right">Diferença</span>
            </div>
            {comparison.map((r) => (
              <div key={r.key} className="grid min-h-9 grid-cols-4 items-center gap-2 border-b border-border/40 text-xs tabular-nums">
                <span className="capitalize">{r.label}</span><span className="truncate text-right text-muted-foreground">{brl(r.foto ?? 0)}</span>
                <span className="truncate text-right">{brl(r.total)}</span><span className={`truncate text-right font-medium ${r.total > (r.foto ?? 0) ? "text-destructive" : "text-foreground"}`}>{signed(r.total - (r.foto ?? 0))}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="relative flex shrink-0 items-center gap-2 pl-1 pr-12">
        <div className="flex h-8 min-w-0 flex-1 items-center gap-3 overflow-x-auto overflow-y-hidden no-scrollbar text-[10px] leading-none text-muted-foreground">
          {visible.map((s) => (
            <button key={s.id} type="button" onClick={() => setFocus(focused === s.id ? null : s.id)}
              className={`press flex h-6 shrink-0 items-center gap-1 transition-opacity ${focused && focused !== s.id ? "opacity-40" : ""}`}>
              <span className="h-[3px] w-3 rounded-full" style={{ background: colorOf(s.id, s.color) }} />
              {s.name}
            </button>
          ))}
        </div>
        {snap && <Button variant="ghost" size="sm" className="h-7 shrink-0 px-2 text-[10px]" onClick={() => setShowDiff(true)}>Vs. foto</Button>}
        <Button variant="outline" size="icon" className="h-7 w-7 shrink-0 rounded-full" aria-label="Fotografar faturas" title={snapLabel ? `Atualizar foto · ${snapLabel}` : "Fotografar faturas"} disabled={!state.workspaceId} onClick={takePhoto}><Camera /></Button>
        <button type="button" className={`${chip} shrink-0`} onClick={() => setMenu(menu ? null : "card")}>
          <SlidersHorizontal className="h-3 w-3" /> Filtros
          {(validCard !== "all" || hiddenCats.length > 0 || hiddenMonths.length > 0) && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
        </button>
        {menu && (
          <>
            <button type="button" aria-label="Fechar" className="fixed inset-0 z-20 cursor-default" onClick={() => setMenu(null)} />
            <div className="absolute right-12 top-9 z-30 max-h-[min(14rem,62vh)] w-64 overflow-y-auto rounded-2xl border bg-popover/95 p-1.5 text-xs shadow-lg backdrop-blur animate-in fade-in zoom-in-95">
              <div className="mb-1 grid grid-cols-4 gap-0.5 rounded-xl bg-muted/50 p-0.5 text-[10px] font-semibold">
                {([["card", "Cartões"], ["cat", "Categorias"], ["month", "Meses"], ["future", "Futuras"]] as const).map(([k, t]) => (
                  <button key={k} type="button" onClick={() => setMenu(k)}
                    className={`press rounded-lg py-1 transition-colors ${menu === k ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}>{t}</button>
                ))}
              </div>
              {menu === "card" && [{ id: "all", name: "Todos os cartões", color: "" }, ...cards].map((c) => (
                <MenuItem key={c.id} on={validCard === c.id} color={c.color || undefined} onClick={() => setCardId(c.id)}>{c.name}</MenuItem>
              ))}
              {menu === "cat" && (
                <>
                  <MenuItem on={hiddenCats.length === 0} onClick={() => setHiddenCats(hiddenCats.length ? [] : series.map((s) => s.id))}>Todas</MenuItem>
                  {series.map((s) => (
                    <MenuItem key={s.id} on={!hiddenCats.includes(s.id)} color={colorOf(s.id, s.color)} onClick={() => toggle(hiddenCats, setHiddenCats, s.id)}>{s.name}</MenuItem>
                  ))}
                </>
              )}
              {menu === "future" && (
                <>
                  <p className="px-2 py-1 text-[10px] text-muted-foreground">Meses tratados como faturas futuras</p>
                  <MenuItem on={futureMonths.length === 0} onClick={() => setFutureSel([])}>Nenhuma</MenuItem>
                  {allKeys.map((k) => (
                    <MenuItem key={k} on={futureMonths.includes(k)} onClick={() => setFutureSel(futureMonths.includes(k) ? futureMonths.filter((x) => x !== k) : [...futureMonths, k])}>
                      <span className="capitalize">{label(k, baseYear)}</span>
                    </MenuItem>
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
          <ComposedChart data={rows} margin={{ top: 22, right: 4, bottom: 4, left: 4 }}>
            <XAxis dataKey="label" axisLine={false} tickLine={false} interval={0}
              tick={{ fill: "var(--muted-foreground)", fontSize: 10, fontWeight: 600 }} />
            <YAxis yAxisId="bar" hide domain={[0, barTop]} />
            <YAxis yAxisId="line" hide key={lineDomain.map(Math.round).join()} domain={lineDomain} allowDataOverflow />
            <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.5, radius: 12 } as object}
              wrapperStyle={{ outline: "none", zIndex: 30 }}
              content={<TrendTooltip series={shown} colorOf={colorOf} showPhoto={showBars} />} />
            {showBars && snap && (
              <Bar yAxisId="bar" dataKey="foto" name="Fotografia" radius={[8, 8, 3, 3]} barSize={14} fill="var(--muted-foreground)" fillOpacity={0.22} isAnimationActive={false} />
            )}
            {showBars && (
              <Bar yAxisId="bar" dataKey="total" radius={[8, 8, 3, 3]} barSize={22} animationDuration={900}>
                {rows.map((r, i) => (
                  <Cell key={i} fill="var(--hero-expense)" fillOpacity={r.key === current ? 0.3 : r.past ? 0.1 : 0.17} />
                ))}
                <LabelList dataKey="total" position="top" offset={6} content={(lp: object) => <BarTopLabel {...lp} fmt={barFmt} />} />
              </Bar>
            )}
            {shown.map((s) => {
              const c = colorOf(s.id, s.color);
              const dim = false;
              return (
                <Line key={s.id} yAxisId="line" type="monotone" dataKey={s.id} stroke={c}
                  strokeWidth={focused === s.id ? 3.5 : 2.25} strokeOpacity={1}
                  strokeDasharray={s.id === NO_PLAN_ID ? "5 4" : undefined}
                  dot={dim ? false : { r: 2.5, fill: c, stroke: "var(--card)", strokeWidth: 1.5 }}
                  activeDot={{ r: 5, stroke: "var(--card)", strokeWidth: 2, fill: c }}
                  animationDuration={1100} animationEasing="ease-out">
                  {(lineLabels || focused === s.id) && (
                    <LabelList dataKey={s.id} position="top" offset={10}
                      content={(lp: object) => <LineValueLabel {...lp} color={c} fmt={barFmt} />} />
                  )}
                </Line>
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

function TrendTooltip({ active, payload, series, colorOf, showPhoto }: {
  active?: boolean;
  payload?: Array<{ payload?: Record<string, number | string | boolean> }>;
  series: { id: string; name: string; color: string }[];
  colorOf: (id: string, c: string) => string;
  showPhoto: boolean;
}) {
  const brl = useBrl();
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  const list = series.map((s) => ({ ...s, v: Number(row[s.id] ?? 0) })).filter((s) => s.v > 0).sort((a, b) => b.v - a.v);
  return (
    <div className="min-w-[200px] space-y-1 rounded-2xl border bg-popover/95 px-3 py-2 text-xs text-popover-foreground shadow-lg backdrop-blur">
      <div className="mb-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        <span>{String(row.label)}</span><span className="normal-case tracking-normal">{row.past ? "fatura" : "futura"}</span>
      </div>
      <div className="flex justify-between gap-4 font-semibold"><span>Fatura</span><span className="tabular-nums">{brl(Number(row.total))}</span></div>
      {showPhoto && typeof row.foto === "number" && <>
        <div className="flex justify-between gap-4 text-muted-foreground"><span>Fotografia</span><span className="tabular-nums">{brl(row.foto)}</span></div>
        <div className="flex justify-between gap-4"><span>Diferença</span><span className="tabular-nums">{Number(row.total) - row.foto > 0 ? "+" : ""}{brl(Number(row.total) - row.foto)}</span></div>
      </>}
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

/** Valor resumido com uma casa decimal: 2,5k / 12,3k / 850,0. */
function compactOne(v: number) {
  if (!Number.isFinite(v) || v === 0) return "0";
  const a = Math.abs(v);
  const sign = v < 0 ? "−" : "";
  if (a >= 1000) return `${sign}${(a / 1000).toFixed(1).replace(".", ",")}k`;
  return `${sign}${a.toFixed(1).replace(".", ",")}`;
}

/** Rótulo discreto no topo de cada barra (valor resumido), com entrada suave. */
function BarTopLabel(p: { x?: number | string; y?: number | string; width?: number | string; value?: number | string; index?: number; fmt: (v: number) => string }) {
  const v = Number(p.value) || 0;
  if (v <= 0) return null;
  const cx = Number(p.x) + Number(p.width) / 2;
  return (
    <text key={`bt-${p.index}-${Math.round(v)}`} className="scale-tick" x={cx} y={Number(p.y) - 6} textAnchor="middle"
      fill="var(--muted-foreground)" fillOpacity={0.7} fontSize={8.5} fontWeight={600}
      style={{ fontVariantNumeric: "tabular-nums", animationDelay: `${(p.index ?? 0) * 40}ms` }}>
      {p.fmt(v).replace(/^R\$\s?/, "")}
    </text>
  );
}

/** Valor de cada ponto da linha, na cor da categoria; some quando o valor é zero. */
function LineValueLabel(p: { x?: number | string; y?: number | string; value?: number | string; index?: number; color: string; fmt: (v: number) => string }) {
  const v = Number(p.value) || 0;
  if (v <= 0) return null;
  return (
    <text key={`lv-${p.index}-${Math.round(v)}`} className="scale-tick" x={Number(p.x)} y={Number(p.y) - 9}
      textAnchor="middle" fill={p.color} fontSize={9} fontWeight={700}
      style={{ fontVariantNumeric: "tabular-nums", animationDelay: `${(p.index ?? 0) * 35}ms` }}>
      {p.fmt(v).replace(/^R\$\s?/, "")}
    </text>
  );
}
