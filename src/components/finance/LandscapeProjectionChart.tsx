import {
  Area,
  Bar,
  Cell,
  ComposedChart,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useBrl, useCompactBrl } from "@/lib/finance/money";
import type { ProjectionPoint } from "./BalanceProjectionChart";

type LabelProps = { x?: number | string; y?: number | string; width?: number | string; index?: number; value?: unknown };

/** Gráfico horizontal em tela cheia: área do acumulado + barras do saldo do mês. */
export function LandscapeProjectionChart({ data, goal }: { data: ProjectionPoint[]; goal: number }) {
  const compact = useCompactBrl();
  const brl = useBrl();
  const last = data[data.length - 1];
  const first = data[0];
  const final = last?.acumulado ?? 0;
  const growth = final - (first?.acumulado ?? 0);
  const goalPct = goal > 0 ? Math.min(100, Math.max(0, Math.round((final / goal) * 100))) : null;
  const barMax = Math.max(1, ...data.map((d) => Math.abs(d.saldoMes)));

  return (
    <div className="flex h-full min-h-0 w-full flex-col gap-3">
      {/* KPIs */}
      <div className="flex shrink-0 items-end gap-3 pr-12 pl-1 animate-in fade-in slide-in-from-top-2 duration-500">
        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Saldo em {last?.label ?? ""}
          </div>
          <div className="text-3xl font-bold leading-none tabular-nums" style={{ color: "var(--hero-accum)" }}>
            {brl(final)}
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
        {goalPct != null && (
          <div className="mb-1 ml-auto flex items-center gap-2">
            <div className="h-2 w-28 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full transition-[width] duration-1000 ease-out"
                style={{ width: `${goalPct}%`, background: "linear-gradient(90deg, var(--hero-accum), var(--hero-income))" }}
              />
            </div>
            <span className="text-[11px] font-semibold tabular-nums text-muted-foreground">{goalPct}% da meta</span>
          </div>
        )}
      </div>

      {/* gráfico */}
      <div className="relative min-h-0 flex-1 rounded-3xl border border-border/60 bg-card/60 p-2 pt-4 shadow-sm animate-in fade-in zoom-in-95 duration-700">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 22, right: 18, bottom: 4, left: 18 }}>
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
            <YAxis yAxisId="acc" hide domain={[(m: number) => Math.min(m, goal > 0 ? goal : m), (m: number) => Math.max(m, goal > 0 ? goal : m)]} padding={{ top: 24, bottom: 8 }} />
            <YAxis yAxisId="bar" hide domain={[-barMax * 3, barMax * 1.2]} />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.5, radius: 12 } as object}
              contentStyle={{ borderRadius: 16, border: "1px solid var(--border)", background: "var(--popover)", fontSize: 12, color: "var(--popover-foreground)" }}
              itemStyle={{ color: "var(--popover-foreground)" }}
              formatter={(v: number, name: string) => [brl(v), name === "acumulado" ? "Acumulado" : "Saldo do mês"]}
            />
            <Bar yAxisId="bar" dataKey="saldoMes" radius={[6, 6, 6, 6]} barSize={14} animationDuration={900}>
              {data.map((d, i) => (
                <Cell key={i} fill={d.saldoMes >= 0 ? "var(--hero-income)" : "var(--hero-expense)"} fillOpacity={d.isCurrent ? 0.9 : 0.45} />
              ))}
            </Bar>
            {goal > 0 && (
              <ReferenceLine
                yAxisId="acc"
                y={goal}
                stroke="var(--hero-income)"
                strokeDasharray="6 6"
                strokeWidth={1.5}
                label={{ value: `META ${compact(goal)}`, position: "insideTopLeft", fill: "var(--hero-income)", fontSize: 10, fontWeight: 700 }}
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
                  if (data.length > 8 && i % 2 === 1 && !pt.isCurrent && i !== data.length - 1) return null;
                  return (
                    <text
                      key={i}
                      x={Number(p.x)}
                      y={Number(p.y) - 12}
                      textAnchor="middle"
                      style={{ fill: "var(--hero-accum)", fontSize: pt.isCurrent ? 12 : 10, fontWeight: pt.isCurrent ? 800 : 600 }}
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
