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
  const brl = useBrl();
  const hasFaturas = useMemo(() => data.some((d) => d.faturas > 0), [data]);
  const maxFatura = useMemo(() => Math.max(0, ...data.map((d) => d.faturas)), [data]);
  const faturaDomain = useMemo(() => [0, (maxFatura || 1) * 1.18] as [number, number], [maxFatura]);
  const step = data.length > 6 ? 2 : 1;
  const showLabel = (index: number, isCurrent: boolean) =>
    isCurrent || index === 0 || index === data.length - 1 || index % step === 0;
  const monthFont = data.length > 8 ? 8 : data.length > 6 ? 8.5 : 9.5;

  const last = data[data.length - 1];
  const finalAccum = last?.acumulado ?? 0;
  const goalPct = goal > 0 ? Math.round((finalAccum / goal) * 100) : null;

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
      {/* saldo de cada mês — linha única, alinhada às colunas do gráfico */}
      <div
        className="flex items-end"
        style={{ paddingLeft: MARGIN.left, paddingRight: MARGIN.right }}
      >
        {data.map((d, i) => (
          <div
            key={`m-${i}`}
            className="min-w-0 flex-1 truncate text-center tabular-nums"
            style={{
              color: d.saldoMes >= 0 ? "var(--hero-income)" : "var(--hero-expense)",
              fontSize: monthFont,
              fontWeight: d.isCurrent ? 700 : 600,
              opacity: d.isCurrent ? 1 : 0.85,
              lineHeight: 1.2,
            }}
          >
            {(d.saldoMes > 0 ? "↑" : d.saldoMes < 0 ? "↓" : "") + compact(d.saldoMes)}
          </div>
        ))}
      </div>

      {/* saldo acumulado + meta */}
      <div className="h-48">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ ...MARGIN, top: 26, bottom: 2 }}>
            <defs>
              <linearGradient id="oraAccum" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--hero-accum)" stopOpacity={0.32} />
                <stop offset="100%" stopColor="var(--hero-accum)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="label" hide />
            <YAxis hide domain={["auto", "auto"]} padding={{ top: 26, bottom: 14 }} />
            {tooltip}
            {goal > 0 && (
              <ReferenceLine
                y={goal}
                stroke="var(--hero-line)"
                strokeDasharray="5 5"
                strokeWidth={1.25}
                strokeOpacity={0.6}
                isFront
                label={{
                  value: `META ${compact(goal)}`,
                  position: "insideTopRight",
                  style: {
                    fill: "var(--hero-line)",
                    fontSize: 8.5,
                    fontWeight: 700,
                    letterSpacing: "0.08em",
                    opacity: 0.8,
                  },
                }}
              />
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
                      y={Number(props.y) - 22}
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
              <LabelList
                dataKey="saldoMes"
                position="top"
                offset={10}
                content={(props: LabelProps) => {
                  const i = props.index ?? 0;
                  const point = data[i];
                  if (!point || props.x == null || props.y == null) return null;
                  if (!showLabel(i, point.isCurrent)) return null;
                  const v = Number(props.value ?? 0);
                  const positive = v >= 0;
                  return (
                    <text
                      key={`s-${i}`}
                      x={props.x}
                      y={Number(props.y) + 14}
                      textAnchor="middle"
                      style={{
                        fill: positive ? "var(--hero-income)" : "var(--hero-expense)",
                        fontSize: point.isCurrent ? 10 : 9,
                        fontWeight: point.isCurrent ? 700 : 600,
                        opacity: point.isCurrent ? 1 : 0.85,
                      }}
                    >
                      {(v > 0 ? "↑ " : v < 0 ? "↓ " : "") + compact(v)}
                    </text>
                  );
                }}
              />
            </Area>
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* 3 — fatura do cartão */}
      {hasFaturas && (
        <div className="mt-1">
          <div className="h-16">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data} margin={{ ...MARGIN, top: 16, bottom: 0 }}>
                <XAxis dataKey="label" hide />
                <YAxis hide domain={faturaDomain} padding={{ top: 12, bottom: 0 }} />
                {tooltip}
                {goal > 0 && (
                  <ReferenceLine
                    y={goal}
                    stroke="var(--hero-line)"
                    strokeDasharray="5 5"
                    strokeWidth={1.25}
                    strokeOpacity={0.5}
                    isFront={false}
                  />
                )}
                <Bar dataKey="faturas" radius={[3, 3, 3, 3]} barSize={12} isAnimationActive={false}>
                  {data.map((d, i) => (
                    <Cell key={i} fill="var(--hero-expense)" fillOpacity={d.isCurrent ? 0.75 : 0.4} />
                  ))}
                  <LabelList
                    dataKey="faturas"
                    content={(props: LabelProps) => {
                      const i = props.index ?? 0;
                      const point = data[i];
                      if (!point || props.x == null || props.y == null) return null;
                      const v = Number(props.value ?? 0);
                      if (!showLabelStatic(v)) return null;
                      return (
                        <text
                          key={`f-${i}`}
                          x={Number(props.x) + Number(props.width ?? 0) / 2}
                          y={Number(props.y) - 5}
                          textAnchor="middle"
                          style={{ fill: "var(--hero-expense)", fontSize: 8.5, fontWeight: 600, opacity: 0.8 }}
                        >
                          {compact(v)}
                        </text>
                      );
                    }}
                  />
                </Bar>
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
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
