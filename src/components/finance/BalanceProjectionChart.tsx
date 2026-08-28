import { useMemo } from "react";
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
import { useBrl, useCompactBrl } from "@/lib/finance/money";

type LabelProps = {
  x?: number | string;
  y?: number | string;
  width?: number | string;
  height?: number | string;
  index?: number;
  value?: number | string | Array<number | string>;
};

export type ProjectionPoint = {
  label: string;
  saldoMes: number;
  acumulado: number;
  receitas: number;
  despesas: number;
  faturas: number;
  meta: number | null;
  isCurrent: boolean;
};

const MARGIN = { top: 22, right: 14, bottom: 0, left: 14 } as const;

/**
 * Projeção do saldo — camadas alinhadas no mesmo eixo temporal:
 * 1. saldo do mês + faturas do cartão (barras, escala própria)
 * 2. linha do saldo acumulado (principal) + linha de meta tracejada
 */
export function BalanceProjectionChart({
  data,
  goal,
}: {
  data: ProjectionPoint[];
  goal: number;
}) {
  const compact = useCompactBrl();
  const hasFaturas = useMemo(() => data.some((d) => d.faturas > 0), [data]);
  const step = data.length > 6 ? 2 : 1;
  const showLabel = (index: number, isCurrent: boolean) =>
    isCurrent || index === 0 || index === data.length - 1 || index % step === 0;

  const tooltip = (
    <Tooltip
      content={<ProjectionTooltip />}
      cursor={{ stroke: "var(--hero-grid)", strokeWidth: 24 }}
      wrapperStyle={{ outline: "none", zIndex: 30 }}
      allowEscapeViewBox={{ x: false, y: true }}
      offset={12}
    />
  );

  return (
    <div className="relative -mx-1">
      {/* 1 — saldo do mês + fatura do cartão, mesmo eixo zero, escala própria */}
      <div className="h-24">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ ...MARGIN, top: 16 }} barGap={6}>
            <XAxis dataKey="label" hide />
            <YAxis hide domain={["auto", "auto"]} padding={{ top: 14, bottom: 14 }} />
            {tooltip}
            <ReferenceLine y={0} stroke="var(--hero-grid)" />
            <Bar dataKey="saldoMes" radius={[3, 3, 3, 3]} barSize={12} isAnimationActive={false}>
              {data.map((d, i) => (
                <Cell
                  key={i}
                  fill={d.saldoMes >= 0 ? "var(--hero-income)" : "var(--hero-expense)"}
                  fillOpacity={d.isCurrent ? 1 : 0.7}
                />
              ))}
              <LabelList
                dataKey="saldoMes"
                content={(props: LabelProps) => {
                  const i = props.index ?? 0;
                  const point = data[i];
                  if (!point || props.x == null || props.y == null) return null;
                  if (!showLabel(i, point.isCurrent)) return null;
                  const v = Number(props.value ?? 0);
                  const y = v >= 0 ? Number(props.y) - 5 : Number(props.y) + Number(props.height ?? 0) + 11;
                  return (
                    <text
                      key={`s-${i}`}
                      x={Number(props.x) + Number(props.width ?? 0) / 2}
                      y={y}
                      textAnchor="middle"
                      style={{
                        fill: v >= 0 ? "var(--hero-income)" : "var(--hero-expense)",
                        fontSize: 9,
                        fontWeight: 600,
                        opacity: point.isCurrent ? 1 : 0.85,
                      }}
                    >
                      {(v > 0 ? "+" : "") + compact(v)}
                    </text>
                  );
                }}
              />
            </Bar>
            {hasFaturas && (
              <Bar dataKey="faturas" radius={[3, 3, 3, 3]} barSize={12} isAnimationActive={false}>
                {data.map((d, i) => (
                  <Cell key={i} fill="var(--hero-expense)" fillOpacity={d.isCurrent ? 0.5 : 0.28} />
                ))}
                <LabelList
                  dataKey="faturas"
                  content={(props: LabelProps) => {
                    const i = props.index ?? 0;
                    const point = data[i];
                    if (!point || props.x == null || props.y == null) return null;
                    if (!showLabel(i, point.isCurrent)) return null;
                    const v = Number(props.value ?? 0);
                    if (!showLabelStatic(v)) return null;
                    return (
                      <text
                        key={`f-${i}`}
                        x={Number(props.x) + Number(props.width ?? 0) / 2}
                        y={Number(props.y) - 5}
                        textAnchor="middle"
                        style={{ fill: "var(--hero-expense)", fontSize: 8.5, fontWeight: 600, opacity: 0.75 }}
                      >
                        {compact(v)}
                      </text>
                    );
                  }}
                />
              </Bar>
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* quebra visual sutil entre as duas escalas */}
      <div className="mx-3 my-1.5 border-t border-dashed" style={{ borderColor: "var(--hero-grid)" }} />

      {/* 2 — saldo acumulado */}
      <div className="h-44">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ ...MARGIN, bottom: 4 }}>
            <defs>
              <linearGradient id="oraAccum" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--hero-accum)" stopOpacity={0.32} />
                <stop offset="100%" stopColor="var(--hero-accum)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis
              dataKey="label"
              tick={{ fill: "var(--hero-axis)", fontSize: 10 }}
              axisLine={false}
              tickLine={false}
              interval={0}
            />
            <YAxis hide domain={["auto", "auto"]} padding={{ top: 18, bottom: 6 }} />
            {tooltip}
            {goal > 0 && (
              <Line
                type="linear"
                connectNulls
                dataKey="meta"
                stroke="var(--hero-line)"
                strokeWidth={1.25}
                strokeDasharray="5 5"
                strokeOpacity={0.5}
                dot={false}
                activeDot={false}
                isAnimationActive={false}
              >
                <LabelList
                  dataKey="meta"
                  content={(props: LabelProps) => {
                    const i = props.index ?? 0;
                    if (i !== data.length - 1 || props.x == null || props.y == null) return null;
                    return (
                      <text
                        key="meta-label"
                        x={Number(props.x) - 4}
                        y={Number(props.y) + 12}
                        textAnchor="end"
                        style={{ fill: "var(--hero-line)", fontSize: 9, fontWeight: 600, opacity: 0.7 }}
                      >
                        {`meta ${compact(Number(props.value ?? 0))}`}
                      </text>
                    );
                  }}
                />
              </Line>
            )}

            <Area
              type="monotone"
              dataKey="acumulado"
              stroke="var(--hero-accum)"
              strokeWidth={2.75}
              strokeLinecap="round"
              fill="url(#oraAccum)"
              dot={(props: { cx?: number; cy?: number; index?: number }) => {
                const i = props.index ?? 0;
                const point = data[i];
                if (!point?.isCurrent || props.cx == null || props.cy == null) {
                  return <g key={`d-${i}`} />;
                }
                return (
                  <g key={`d-${i}`}>
                    <circle cx={props.cx} cy={props.cy} r={7} fill="var(--hero-accum)" fillOpacity={0.18} />
                    <circle
                      cx={props.cx}
                      cy={props.cy}
                      r={3.5}
                      fill="var(--hero-accum)"
                      stroke="var(--hero-bg)"
                      strokeWidth={2}
                    />
                  </g>
                );
              }}
              activeDot={{ r: 4.5, stroke: "var(--hero-bg)", strokeWidth: 2, fill: "var(--hero-accum)" }}
            >
              <LabelList
                dataKey="acumulado"
                position="top"
                offset={10}
                content={(props: LabelProps) => {
                  const i = props.index ?? 0;
                  const point = data[i];
                  if (!point || props.x == null || props.y == null) return null;
                  if (!showLabel(i, point.isCurrent)) return null;
                  return (
                    <text
                      key={`l-${i}`}
                      x={props.x}
                      y={Number(props.y) - 9}
                      textAnchor="middle"
                      style={{
                        fill: "var(--hero-accum)",
                        fontSize: point.isCurrent ? 11 : 9.5,
                        fontWeight: point.isCurrent ? 700 : 600,
                        opacity: point.isCurrent ? 1 : 0.8,
                      }}
                    >
                      {compact(Number(props.value ?? 0))}
                    </text>
                  );
                }}
              />
            </Area>
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* 2 — saldo do mês + fatura do cartão, mesmo eixo zero */}
      <div className="h-28">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ ...MARGIN, top: 18 }} barGap={10}>
            <XAxis
              dataKey="label"
              tick={{ fill: "var(--hero-axis)", fontSize: 10 }}
              axisLine={false}
              tickLine={false}
              interval={0}
            />
            <YAxis hide domain={["auto", "auto"]} padding={{ top: 14, bottom: 14 }} />
            {tooltip}
            <ReferenceLine y={0} stroke="var(--hero-grid)" />
            <Bar dataKey="saldoMes" radius={[3, 3, 3, 3]} barSize={8} isAnimationActive={false}>
              {data.map((d, i) => (
                <Cell
                  key={i}
                  fill={d.saldoMes >= 0 ? "var(--hero-income)" : "var(--hero-expense)"}
                  fillOpacity={d.isCurrent ? 1 : 0.7}
                />
              ))}
              <LabelList
                dataKey="saldoMes"
                content={(props: LabelProps) => {
                  const i = props.index ?? 0;
                  const point = data[i];
                  if (!point || props.x == null || props.y == null) return null;
                  if (!showLabel(i, point.isCurrent)) return null;
                  const v = Number(props.value ?? 0);
                  const y = v >= 0 ? Number(props.y) - 5 : Number(props.y) + Number(props.height ?? 0) + 11;
                  return (
                    <text
                      key={`s-${i}`}
                      x={Number(props.x) + Number(props.width ?? 0) / 2}
                      y={y}
                      textAnchor="middle"
                      style={{
                        fill: v >= 0 ? "var(--hero-income)" : "var(--hero-expense)",
                        fontSize: 9,
                        fontWeight: 600,
                        opacity: point.isCurrent ? 1 : 0.85,
                      }}
                    >
                      {(v > 0 ? "+" : "") + compact(v)}
                    </text>
                  );
                }}
              />
            </Bar>
            {hasFaturas && (
              <Bar dataKey="faturas" radius={[3, 3, 3, 3]} barSize={8} isAnimationActive={false}>
                {data.map((d, i) => (
                  <Cell key={i} fill="var(--hero-expense)" fillOpacity={d.isCurrent ? 0.5 : 0.28} />
                ))}
                <LabelList
                  dataKey="faturas"
                  content={(props: LabelProps) => {
                    const i = props.index ?? 0;
                    const point = data[i];
                    if (!point || props.x == null || props.y == null) return null;
                    if (!showLabel(i, point.isCurrent)) return null;
                    const v = Number(props.value ?? 0);
                    if (!showLabelStatic(v)) return null;
                    return (
                      <text
                        key={`f-${i}`}
                        x={Number(props.x) + Number(props.width ?? 0) / 2}
                        y={Number(props.y) - 5}
                        textAnchor="middle"
                        style={{ fill: "var(--hero-expense)", fontSize: 8.5, fontWeight: 600, opacity: 0.75 }}
                      >
                        {compact(v)}
                      </text>
                    );
                  }}
                />
              </Bar>
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

    </div>
  );
}

function showLabelStatic(v: number) {
  return Number.isFinite(v) && v !== 0;
}

function ProjectionTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ payload?: ProjectionPoint }>;
  label?: string;
}) {
  const brl = useBrl();
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  const diff = row.meta != null ? row.acumulado - row.meta : null;
  return (
    <div className="min-w-[196px] rounded-2xl border bg-background/95 px-3.5 py-2.5 text-xs shadow-lg backdrop-blur">
      <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-foreground">{label}</div>
      <div className="mt-2 space-y-1.5">
        <Row color="var(--hero-accum)" name="Saldo acumulado" value={brl(row.acumulado)} strong />
        <Row
          color={row.saldoMes >= 0 ? "var(--hero-income)" : "var(--hero-expense)"}
          name="Saldo do mês"
          value={(row.saldoMes > 0 ? "+" : "") + brl(row.saldoMes)}
        />
        {row.faturas > 0 && (
          <Row color="var(--hero-expense)" name="Fatura do cartão" value={brl(row.faturas)} />
        )}
        {row.meta != null && (
          <>
            <Row color="var(--hero-line)" name="Meta" value={brl(row.meta)} dashed />
            <div className="mt-1.5 flex items-center justify-between gap-3 border-t pt-1.5">
              <span className="text-muted-foreground">Diferença</span>
              <span
                className="tabular-nums font-semibold"
                style={{ color: (diff ?? 0) >= 0 ? "var(--hero-income)" : "var(--hero-expense)" }}
              >
                {(diff ?? 0) > 0 ? "+" : ""}
                {brl(diff ?? 0)}
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Row({
  color,
  name,
  value,
  strong,
  dashed,
}: {
  color: string;
  name: string;
  value: string;
  strong?: boolean;
  dashed?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="flex items-center gap-1.5 text-muted-foreground">
        <span
          className="h-[3px] w-3.5 rounded-full"
          style={
            dashed
              ? { backgroundImage: `repeating-linear-gradient(90deg, ${color} 0 3px, transparent 3px 6px)` }
              : { background: color }
          }
        />
        {name}
      </span>
      <span className={`tabular-nums text-foreground ${strong ? "font-semibold" : "font-medium"}`}>{value}</span>
    </div>
  );
}
