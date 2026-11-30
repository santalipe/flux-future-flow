import { useEffect, useMemo, useState } from "react";
import {
  Area,
  Bar,
  Cell,
  ComposedChart,
  LabelList,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Camera, ChevronDown, Pencil, X } from "lucide-react";
import { useFinance } from "@/lib/finance/store";
import { diffSnapshotItems, snapshotItems, START_MONTH, type ItemChange, type SnapItem } from "@/lib/finance/snapshot-diff";
import { useBrl, useCompactBrl } from "@/lib/finance/money";
import type { ProjectionPoint } from "./BalanceProjectionChart";
import { LongPressText } from "@/components/finance/LongPressText";

type LabelProps = { x?: number | string; y?: number | string; width?: number | string; index?: number; value?: unknown };

type Snapshot = { takenAt: string; values: Record<string, number>; items?: SnapItem[] };
const SNAP_KEY = "ora:projection-snapshot";

function SmallCents({ text }: { text: string }) {
  const comma = text.lastIndexOf(",");
  if (comma < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, comma)}
      <span className="text-[0.65em] opacity-80">{text.slice(comma)}</span>
    </>
  );
}

const kpiBox = "flex min-w-0 flex-1 flex-col gap-1 rounded-2xl border border-border/60 bg-card/60 px-3 py-2";
const kpiLabel = "truncate text-[9px] font-semibold uppercase tracking-[0.14em] text-muted-foreground";
const kpiValue = "truncate text-sm font-bold leading-none tabular-nums";

/** Gráfico horizontal em tela cheia: patrimônio acumulado, faturas, meta e fotografia comparativa. */
export function LandscapeProjectionChart({
  data,
  goal,
  onGoalChange,
}: {
  data: ProjectionPoint[];
  goal: number;
  onGoalChange?: (v: number) => void;
}) {
  const compact = useCompactBrl();
  const brl = useBrl();
  const finance = useFinance();
  const [editingGoal, setEditingGoal] = useState(false);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [showDiff, setShowDiff] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SNAP_KEY);
      if (raw) setSnap(JSON.parse(raw));
    } catch { /* noop */ }
  }, []);

  const takeSnapshot = () => {
    const s: Snapshot = { takenAt: new Date().toISOString(), values: Object.fromEntries(data.map((d) => [d.label, d.acumulado])), items: snapshotItems(finance) };
    setSnap(s);
    try { localStorage.setItem(SNAP_KEY, JSON.stringify(s)); } catch { /* noop */ }
  };

  const rows = useMemo(
    () => data.map((d) => ({ ...d, foto: snap && d.label in snap.values ? snap.values[d.label] : null })),
    [data, snap],
  );

  const last = data[data.length - 1];
  const first = data[0];
  const final = last?.acumulado ?? 0;
  const initial = first ? first.acumulado - first.saldoMes : 0;
  const growth = final - initial;
  const snapFinal = snap && last ? snap.values[last.label] : null;
  const snapDiff = snapFinal != null ? final - snapFinal : null;
  const fatMax = Math.max(1, ...data.map((d) => d.faturas));
  const hasFaturas = data.some((d) => d.faturas > 0);

  // domínio do patrimônio com respiro para os rótulos; base das barras de fatura alinhada à linha do zero
  const { accMin, accMax, fatMin, fatTop } = useMemo(() => {
    const vals = data.map((d) => d.acumulado);
    if (snap) vals.push(...Object.values(snap.values));
    if (goal > 0) vals.push(goal);
    const lo = Math.min(0, ...vals);
    const hi = Math.max(0, ...vals);
    const span = Math.max(1, hi - lo);
    const top = hi + span * 0.14;
    const bottom = lo - span * 0.04;
    const topFat = fatMax * 4;
    return { accMin: bottom, accMax: top, fatMin: bottom < 0 ? (topFat * bottom) / top : 0, fatTop: topFat };
  }, [data, snap, goal, fatMax]);
  const snapLabel = snap
    ? new Date(snap.takenAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
    : null;

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col gap-3">
      {showDiff && snap && (
        <SnapshotDiffPanel rows={rows} changes={snap.items ? diffSnapshotItems(snap.items, snapshotItems(finance)) : null} snapLabel={snapLabel ?? ""} onClose={() => setShowDiff(false)} />
      )}
      {/* KPIs */}
      <div className="flex shrink-0 items-stretch gap-2 pr-12 pl-1 animate-in fade-in slide-in-from-top-2 duration-500">
        <div className={kpiBox}>
          <div className={kpiLabel}>Saldo inicial</div>
          <div className={`${kpiValue} text-muted-foreground`}>
            <SmallCents text={brl(initial)} />
          </div>
        </div>
        <div className={kpiBox}>
          <div className={kpiLabel}>Saldo final</div>
          <div className={kpiValue} style={{ color: "var(--hero-accum)" }}>
            <SmallCents text={brl(final)} />
          </div>
        </div>
        <div className={kpiBox}>
          <div className={kpiLabel}>Crescimento</div>
          <div className={kpiValue} style={growth < 0 ? { color: "var(--hero-expense)" } : undefined}>
            {growth >= 0 ? "▲ " : "▼ "}
            <SmallCents text={brl(Math.abs(growth))} />
          </div>
        </div>
        {snapDiff != null && (
          <button type="button" onClick={() => setShowDiff(true)} className={`${kpiBox} press text-left`}>
            <div className={kpiLabel}>Vs. foto ›</div>
            <div className={kpiValue} style={snapDiff < 0 ? { color: "var(--hero-expense)" } : undefined}>
              {snapDiff >= 0 ? "+" : "−"}
              <SmallCents text={brl(Math.abs(snapDiff))} />
            </div>
          </button>
        )}
        <button
          type="button"
          onClick={takeSnapshot}
          className="press ml-auto inline-flex shrink-0 items-center gap-1 self-center rounded-full border border-border px-2.5 py-1 text-[11px] text-muted-foreground"
          aria-label="Fotografar projeção"
        >
          <Camera className="h-3 w-3" /> {snapLabel ? `foto ${snapLabel}` : "fotografar"}
        </button>
      </div>

      {/* gráfico */}
      <div className="relative min-h-0 flex-1 rounded-3xl border border-border/60 bg-card/60 p-2 pt-4 shadow-sm animate-in fade-in zoom-in-95 duration-700">
        {(goal > 0 || onGoalChange) && (
          <div className="absolute right-4 top-3 z-10">
            {editingGoal && onGoalChange ? (
              <input
                autoFocus
                type="tel"
                inputMode="numeric"
                defaultValue={goal > 0 ? String(Math.round(goal)) : ""}
                placeholder="Meta em R$"
                onBlur={(e) => {
                  const v = Number(e.target.value.replace(/\D/g, ""));
                  onGoalChange(Number.isFinite(v) ? v : 0);
                  setEditingGoal(false);
                }}
                onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
                className="h-7 w-28 rounded-full border border-border bg-transparent px-3 text-xs outline-none tabular-nums"
              />
            ) : (
              <button
                type="button"
                onClick={() => onGoalChange && setEditingGoal(true)}
                className="press inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums"
                style={{ color: "var(--hero-income)" }}
              >
                {goal > 0 ? <>Meta {compact(goal)}</> : "definir meta"} {onGoalChange && <Pencil className="h-2.5 w-2.5" />}
              </button>
            )}
          </div>
        )}
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 22, right: 22, bottom: 4, left: 22 }}>
            <defs>
              <linearGradient id="oraLandAccum" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--hero-accum)" stopOpacity={0.4} />
                <stop offset="100%" stopColor="var(--hero-accum)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              interval={0}
              tick={{ fill: "var(--muted-foreground)", fontSize: 10, fontWeight: 600 }}
              tickFormatter={(v: string) => String(v).slice(0, 3)}
            />
            <YAxis yAxisId="acc" hide domain={[accMin, accMax]} />
            {/* faturas ocupam só a faixa inferior do gráfico, com a base na linha do zero */}
            <YAxis yAxisId="fat" hide domain={[fatMin, fatTop]} />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.5, radius: 12 } as object}
              content={<LandTooltip />}
              wrapperStyle={{ outline: "none", zIndex: 30 }}
            />
            <ReferenceLine yAxisId="acc" y={0} stroke="var(--muted-foreground)" strokeOpacity={0.45} strokeWidth={1} />
            {hasFaturas && (
              <Bar yAxisId="fat" dataKey="faturas" radius={[5, 5, 2, 2]} barSize={12} animationDuration={900}>
                {rows.map((d, i) => (
                  <Cell key={i} fill="var(--hero-expense)" fillOpacity={d.isCurrent ? 0.55 : 0.22} />
                ))}
              </Bar>
            )}
            {goal > 0 && (
              <ReferenceLine yAxisId="acc" y={goal} stroke="var(--hero-income)" strokeDasharray="6 6" strokeWidth={1.5} strokeOpacity={0.7} />
            )}
            {snap && (
              <Line
                yAxisId="acc"
                type="monotone"
                dataKey="foto"
                stroke="var(--muted-foreground)"
                strokeOpacity={0.6}
                strokeWidth={1.75}
                strokeDasharray="3 4"
                dot={false}
                activeDot={false}
                connectNulls
                isAnimationActive={false}
              />
            )}
            <Area
              yAxisId="acc"
              type="monotone"
              dataKey="acumulado"
              stroke="var(--hero-accum)"
              strokeWidth={3}
              fill="url(#oraLandAccum)"
              animationDuration={1200}
              animationEasing="ease-out"
              dot={(p: { cx?: number; cy?: number; index?: number }) => {
                const pt = data[p.index ?? 0];
                if (p.cx == null || p.cy == null) return <g key={p.index} />;
                return (
                  <g key={p.index}>
                    {pt?.isCurrent && (
                      <circle cx={p.cx} cy={p.cy} r={10} fill="var(--hero-accum)" fillOpacity={0.25}>
                        <animate attributeName="r" values="6;12;6" dur="2s" repeatCount="indefinite" />
                      </circle>
                    )}
                    <circle cx={p.cx} cy={p.cy} r={pt?.isCurrent ? 5 : 3.5} fill="var(--hero-accum)" stroke="var(--card)" strokeWidth={2} />
                  </g>
                );
              }}
              activeDot={{ r: 7, stroke: "var(--card)", strokeWidth: 3, fill: "var(--hero-accum)" }}
            >
              <LabelList
                dataKey="acumulado"
                content={(p: LabelProps) => {
                  const i = p.index ?? 0;
                  const pt = data[i];
                  if (!pt || p.x == null || p.y == null) return null;
                  const small = data.length > 9;
                  return (
                    <text
                      key={i}
                      x={Number(p.x)}
                      y={Number(p.y) - 12}
                      textAnchor="middle"
                      style={{
                        fill: "var(--hero-accum)",
                        fontSize: pt.isCurrent ? (small ? 10.5 : 12) : small ? 8.5 : 10,
                        fontWeight: pt.isCurrent ? 800 : 600,
                      }}
                    >
                      {compact(Number(p.value ?? 0))}
                    </text>
                  );
                }}
              />
            </Area>
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function LandTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ payload?: ProjectionPoint & { foto: number | null } }>;
  label?: string;
}) {
  const brl = useBrl();
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  const line = (name: string, value: number, color: string, strong?: boolean) => (
    <div className="flex items-center justify-between gap-4">
      <span className="flex items-center gap-1.5 text-muted-foreground">
        <span className="h-[3px] w-3 rounded-full" style={{ background: color }} />
        {name}
      </span>
      <span className={`tabular-nums text-foreground ${strong ? "font-semibold" : "font-medium"}`}>{brl(value)}</span>
    </div>
  );
  return (
    <div className="min-w-[190px] space-y-1 rounded-2xl border bg-popover/95 px-3 py-2 text-xs text-popover-foreground shadow-lg backdrop-blur">
      <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em]">{label}</div>
      {line("Patrimônio", row.acumulado, "var(--hero-accum)", true)}
      {row.foto != null && line("Fotografia", row.foto, "var(--muted-foreground)")}
      {line("Saldo do mês", row.saldoMes, row.saldoMes >= 0 ? "var(--hero-income)" : "var(--hero-expense)")}
      {row.faturas > 0 && line("Faturas", row.faturas, "var(--hero-expense)")}
    </div>
  );
}

function SnapshotDiffPanel({
  rows, changes, snapLabel, onClose,
}: {
  rows: { label: string; acumulado: number; foto: number | null }[];
  changes: ItemChange[] | null;
  snapLabel: string;
  onClose: () => void;
}) {
  const brl = useBrl();
  const [open, setOpen] = useState<string | null>(null);
  const list = rows.filter((r) => r.foto != null);
  const byMonth = new Map<string, ItemChange[]>();
  for (const c of changes ?? []) byMonth.set(c.month, [...(byMonth.get(c.month) ?? []), c]);
  let prev = 0;
  const lines = list.map((r) => {
    const diff = r.acumulado - (r.foto as number);
    const delta = diff - prev;
    prev = diff;
    return { ...r, diff, delta };
  });
  const startChanges = byMonth.get(START_MONTH) ?? [];
  const total = lines.length ? lines[lines.length - 1].diff : 0;
  const sign = (n: number) => (Math.abs(n) < 0.005 ? "" : n > 0 ? "+" : "−");
  const tone = (n: number) => (n < -0.004 ? { color: "var(--hero-expense)" } : undefined);
  const kindLabel = { novo: "novo", removido: "removido", alterado: "alterado" } as const;
  const Items = ({ items }: { items: ItemChange[] }) => (
    <div className="mb-1 ml-3 border-l border-border/70 pl-3 animate-in fade-in slide-in-from-top-1 duration-200">
      {items.map((c) => (
        <div key={c.k} className="flex min-h-8 items-center gap-2 text-[11px] tabular-nums">
          <LongPressText text={c.name} className="min-w-0 flex-1" />
          <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-muted-foreground">{kindLabel[c.kind]}</span>
          <span className="w-24 shrink-0 truncate text-right text-muted-foreground">
            {c.kind === "alterado" ? <><SmallCents text={brl(c.before)} /> → <SmallCents text={brl(c.after)} /></> : <SmallCents text={brl(c.kind === "novo" ? c.after : c.before)} />}
          </span>
          <span className="w-20 shrink-0 text-right font-semibold" style={tone(c.delta)}>{sign(c.delta)}<SmallCents text={brl(Math.abs(c.delta))} /></span>
        </div>
      ))}
    </div>
  );
  const top = (changes ?? []).slice(0, 3);
  return (
    <div className="absolute inset-0 z-20 flex flex-col gap-2 rounded-2xl bg-background p-2 animate-in fade-in duration-200">
      <div className="flex items-center justify-between gap-2 pl-1">
        <div className="min-w-0">
          <div className={kpiLabel}>Atual vs. foto · <span style={tone(total)}>{sign(total)}{brl(Math.abs(total))}</span></div>
          <div className="truncate text-[11px] text-muted-foreground">
            foto de {snapLabel}
            {changes && top.length > 0 && <> · mais pesaram: {top.map((c) => c.name).join(", ")}</>}
            {changes && top.length === 0 && <> · nenhum item mudou</>}
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label="Fechar" className="press grid h-8 w-8 shrink-0 place-items-center rounded-full border">
          <X className="h-4 w-4" />
        </button>
      </div>
      {!changes && (
        <div className="rounded-xl bg-muted/60 px-3 py-2 text-[11px] text-muted-foreground">
          Esta foto é antiga e não guardou os itens. Tire uma nova foto para ver o que mudou em cada mês.
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="grid grid-cols-[1fr_repeat(4,minmax(0,1fr))] gap-x-3 border-b px-2 pb-1 text-[9px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          <span>Mês</span><span className="text-right">Foto</span><span className="text-right">Atual</span>
          <span className="text-right">Diferença</span><span className="text-right">Mudou no mês</span>
        </div>
        {startChanges.length > 0 && (
          <>
            <button type="button" onClick={() => setOpen(open === START_MONTH ? null : START_MONTH)} className="grid min-h-9 w-full grid-cols-[1fr_repeat(4,minmax(0,1fr))] items-center gap-x-3 px-2 text-left text-xs tabular-nums">
              <span className="flex items-center gap-1">Saldo das contas <ChevronDown className={`h-3 w-3 transition-transform ${open === START_MONTH ? "rotate-180" : ""}`} /></span>
              <span /><span /><span />
              <span className="truncate text-right" style={tone(startChanges.reduce((s, c) => s + c.delta, 0))}>{sign(startChanges.reduce((s, c) => s + c.delta, 0))}<SmallCents text={brl(Math.abs(startChanges.reduce((s, c) => s + c.delta, 0)))} /></span>
            </button>
            {open === START_MONTH && <Items items={startChanges} />}
          </>
        )}
        {lines.map((l) => {
          const items = byMonth.get(l.label) ?? [];
          const can = items.length > 0;
          const isOpen = open === l.label;
          return (
            <div key={l.label}>
              <button type="button" disabled={!can} onClick={() => setOpen(isOpen ? null : l.label)} className="grid min-h-9 w-full grid-cols-[1fr_repeat(4,minmax(0,1fr))] items-center gap-x-3 px-2 text-left text-xs tabular-nums">
                <span className="flex items-center gap-1 capitalize">
                  {l.label}
                  {can && <span className="flex items-center text-[10px] normal-case text-muted-foreground">· {items.length}<ChevronDown className={`h-3 w-3 transition-transform ${isOpen ? "rotate-180" : ""}`} /></span>}
                </span>
                <span className="truncate text-right text-muted-foreground"><SmallCents text={brl(l.foto as number)} /></span>
                <span className="truncate text-right"><SmallCents text={brl(l.acumulado)} /></span>
                <span className="truncate text-right font-semibold" style={tone(l.diff)}>{sign(l.diff)}<SmallCents text={brl(Math.abs(l.diff))} /></span>
                <span className="truncate text-right" style={tone(l.delta)}>{sign(l.delta)}<SmallCents text={brl(Math.abs(l.delta))} /></span>
              </button>
              {isOpen && <Items items={items} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}
