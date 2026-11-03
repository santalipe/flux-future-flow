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
import { Camera, Pencil } from "lucide-react";
import { useBrl, useCompactBrl } from "@/lib/finance/money";
import type { ProjectionPoint } from "./BalanceProjectionChart";

type LabelProps = { x?: number | string; y?: number | string; width?: number | string; index?: number; value?: unknown };

type Snapshot = { takenAt: string; values: Record<string, number> };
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
  const [editingGoal, setEditingGoal] = useState(false);
  const [snap, setSnap] = useState<Snapshot | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SNAP_KEY);
      if (raw) setSnap(JSON.parse(raw));
    } catch { /* noop */ }
  }, []);

  const takeSnapshot = () => {
    const s: Snapshot = { takenAt: new Date().toISOString(), values: Object.fromEntries(data.map((d) => [d.label, d.acumulado])) };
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
    <div className="flex h-full min-h-0 w-full flex-col gap-3">
      {/* KPIs */}
      <div className="flex shrink-0 items-end gap-4 pr-12 pl-1 animate-in fade-in slide-in-from-top-2 duration-500">
        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Saldo inicial</div>
          <div className="text-lg font-bold leading-none tabular-nums text-muted-foreground">
            <SmallCents text={brl(initial)} />
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Saldo final</div>
          <div className="text-lg font-bold leading-none tabular-nums" style={{ color: "var(--hero-accum)" }}>
            <SmallCents text={brl(final)} />
          </div>
        </div>
        <span
          className="mb-0.5 rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums"
          style={{
            color: growth >= 0 ? "var(--hero-income)" : "var(--hero-expense)",
            background: `color-mix(in oklab, ${growth >= 0 ? "var(--hero-income)" : "var(--hero-expense)"} 14%, transparent)`,
          }}
        >
          {growth >= 0 ? "▲" : "▼"} {compact(Math.abs(growth))}
        </span>
        <button
          type="button"
          onClick={takeSnapshot}
          className="press mb-0.5 inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11px] text-muted-foreground"
          aria-label="Fotografar projeção"
        >
          <Camera className="h-3 w-3" /> {snapLabel ? `foto ${snapLabel}` : "fotografar"}
        </button>
        <div className="mb-0.5 ml-auto flex flex-col items-end gap-1">
          {onGoalChange && (
            editingGoal ? (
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
                onClick={() => setEditingGoal(true)}
                className="press inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums text-muted-foreground"
              >
                {goal > 0 ? <>Meta {compact(goal)}</> : "definir meta"} <Pencil className="h-2.5 w-2.5" />
              </button>
            )
          )}
          {goalPct != null && (
            <div className="flex items-center gap-2">
              <div className="h-2 w-28 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full transition-[width] duration-1000 ease-out"
                  style={{ width: `${goalPct}%`, background: "linear-gradient(90deg, var(--hero-accum), var(--hero-income))" }}
                />
              </div>
              <span className="text-[11px] font-semibold tabular-nums text-muted-foreground">{goalPct}%</span>
            </div>
          )}
        </div>
      </div>

      {/* gráfico */}
      <div className="relative min-h-0 flex-1 rounded-3xl border border-border/60 bg-card/60 p-2 pt-4 shadow-sm animate-in fade-in zoom-in-95 duration-700">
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
            <YAxis
              yAxisId="acc"
              hide
              domain={[
                (m: number) => Math.min(m, 0, goal > 0 ? goal : m),
                (m: number) => Math.max(m, 0, goal > 0 ? goal : m),
              ]}
              padding={{ top: 28, bottom: 8 }}
            />
            {/* faturas ocupam só a faixa inferior do gráfico */}
            <YAxis yAxisId="fat" hide domain={[0, fatMax * 4]} />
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
                <LabelList
                  dataKey="faturas"
                  content={(p: LabelProps) => {
                    const v = Number(p.value ?? 0);
                    if (!v || p.x == null || p.y == null) return null;
                    return (
                      <text
                        key={p.index}
                        x={Number(p.x) + Number(p.width ?? 0) / 2}
                        y={Number(p.y) - 4}
                        textAnchor="middle"
                        style={{ fill: "var(--hero-expense)", fontSize: 8, fontWeight: 600, opacity: 0.7 }}
                      >
                        {compact(v)}
                      </text>
                    );
                  }}
                />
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
      {line("Receitas", row.receitas, "var(--hero-income)")}
      {line("Despesas", row.despesas, "var(--hero-expense)")}
      {line("Saldo do mês", row.saldoMes, row.saldoMes >= 0 ? "var(--hero-income)" : "var(--hero-expense)")}
      {row.faturas > 0 && line("Faturas", row.faturas, "var(--hero-expense)")}
    </div>
  );
}
