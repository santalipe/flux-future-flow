import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { useBrlShort } from "@/lib/finance/money";
import { csvInvoiceBuckets, readCsvHistory, type CsvHistory } from "@/lib/finance/csv-history";
import { invoicePace } from "@/lib/finance/invoice-pace";
import { usePrivacy } from "@/lib/finance/privacy";

const localDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const monthLabel = (month: string) => new Date(`${month}-01T12:00:00`).toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");

export function InvoicePace({ cardIds, month }: { cardIds: string[]; month: string }) {
  const brl = useBrlShort();
  const { privacy } = usePrivacy();
  const [history, setHistory] = useState<CsvHistory>({ purchases: {}, importedAt: {}, assigned: {}, renamed: {} });
  const [selectedWeek, setSelectedWeek] = useState<number | null>(null);
  useEffect(() => {
    const refresh = () => setHistory(readCsvHistory());
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    return () => { window.removeEventListener("storage", refresh); window.removeEventListener("focus", refresh); };
  }, []);
  useEffect(() => setSelectedWeek(null), [month]);
  const pace = useMemo(() => invoicePace(csvInvoiceBuckets(history, cardIds), month, localDate(new Date())), [history, cardIds, month]);
  const week = selectedWeek === null ? undefined : pace.weeks[selectedWeek];
  const value = week?.current ?? pace.total;
  const benchmarkValue = week?.benchmark ?? pace.benchmarkTotal;
  const difference = value - benchmarkValue;
  const percent = benchmarkValue > 0 ? difference / benchmarkValue * 100 : null;
  const hasBenchmark = pace.benchmarkCount > 0;
  const points = [...pace.currentPoints, ...(hasBenchmark ? pace.benchmarkPoints : [])];
  const min = Math.min(0, ...points.map((p) => p.value));
  const max = Math.max(1, ...points.map((p) => p.value));
  const x = (day: number) => 5 + day / pace.days * 320;
  const y = (amount: number) => 91 - (amount - min) / (max - min) * 78;
  const path = (series: typeof pace.currentPoints) => series.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.day)},${y(p.value)}`).join(" ");
  const end = pace.currentPoints.at(-1);
  return (
    <section aria-label="Ritmo de compras do CSV" className="mx-3 mt-2 border-t border-hero-foreground/10 pt-3 pb-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[11px] font-medium text-hero-foreground/75">ritmo dos cartões · CSV</h3>
          <p className="mt-0.5 text-[10px] tabular-nums text-hero-foreground/55">{week ? `dias ${week.start}–${week.end}` : pace.hasCurrent ? `até ${String(pace.cutoff).padStart(2, "0")}/${pace.period.slice(5, 7)}` : `fatura ${monthLabel(month)} · sem CSV`}</p>
        </div>
        {hasBenchmark && pace.hasCurrent && <div className="shrink-0 text-right">
          <p className={`text-sm font-semibold tabular-nums ${difference > 0 ? "text-hero-expense" : difference < 0 ? "text-hero-income" : "text-hero-foreground/70"}`}>{privacy ? "•••" : percent === null ? brl(difference) : `${percent > 0 ? "+" : ""}${percent.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}</p>
          <p className="text-[9px] text-hero-foreground/55">{difference > 0 ? "acima" : difference < 0 ? "abaixo" : "igual"} à média no período</p>
        </div>}
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-2 text-[10px] text-hero-foreground/65">
        <span className="flex min-w-0 items-center gap-1.5"><span className="h-0.5 w-3 shrink-0 bg-hero-accum" />fatura {monthLabel(month)}</span><span className="text-xs font-semibold tabular-nums text-hero-foreground">{pace.hasCurrent ? brl(value) : "—"}</span>
      </div>
      <div className="mt-1 flex items-baseline justify-between gap-2 text-[10px] text-hero-foreground/55">
        <span className="flex min-w-0 items-center gap-1.5"><span className="w-3 shrink-0 border-t border-dashed border-hero-foreground/48" />média anterior · {pace.benchmarkCount} {pace.benchmarkCount === 1 ? "fatura" : "faturas"}</span><span className="text-xs tabular-nums">{hasBenchmark ? brl(benchmarkValue) : "—"}</span>
      </div>
      <svg viewBox="0 0 330 110" preserveAspectRatio="none" className="invoice-pace-line mt-2 h-28 w-full overflow-visible" role="img" aria-label={`Fatura ${monthLabel(month)} comparada à média de ${pace.benchmarkCount} faturas anteriores`}>
        {week && <rect x={x(week.start - 1)} y="5" width={Math.max(0, x(week.end) - x(week.start - 1))} height="90" className="fill-hero-foreground/6" />}
        {[7, 14, 21].map((day) => <line key={day} x1={x(day)} x2={x(day)} y1="5" y2="95" className="stroke-hero-foreground/15" strokeDasharray="2 4" />)}
        <line x1="5" x2="325" y1={y(0)} y2={y(0)} className="stroke-hero-foreground/15" />
        {hasBenchmark && <path data-series="benchmark" d={path(pace.benchmarkPoints)} fill="none" className="stroke-hero-foreground/48" strokeWidth="1.7" strokeDasharray="4 4" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
        {end && <>
          <path d={`${path(pace.currentPoints)} L${x(end.day)},${y(0)} L5,${y(0)} Z`} className="fill-hero-accum/10" />
          <path data-series="current" d={path(pace.currentPoints)} fill="none" className="stroke-hero-accum" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          <circle cx={x(end.day)} cy={y(end.value)} r="5.5" className="fill-hero-accum/20" /><circle cx={x(end.day)} cy={y(end.value)} r="2.8" className="fill-hero-accum" />
          <line x1={x(pace.cutoff)} x2={x(pace.cutoff)} y1="5" y2="95" className="stroke-hero-foreground/30" strokeDasharray="1 3" />
        </>}
        {[1, 7, 14, 21, pace.days].map((day) => <text key={day} x={x(day)} y="107" textAnchor={day === 1 ? "start" : day === pace.days ? "end" : "middle"} className="fill-hero-foreground/45 text-[8px]">{day}</text>)}
      </svg>
      {!pace.hasCurrent && <p className="mt-2 text-[10px] text-hero-foreground/55">Sem compras importadas nesta fatura.</p>}
      {!hasBenchmark && <p className="mt-2 text-[10px] text-hero-foreground/55">Sem faturas anteriores com valor para comparar.</p>}
      <div className="mt-2 grid grid-cols-4 gap-1">
        {pace.weeks.map((w, i) => <Button key={w.start} variant="ghost" size="sm" disabled={!w.available} aria-pressed={selectedWeek === i}
          aria-label={`Semana ${i + 1}: dias ${w.start} a ${w.end}`} onClick={() => setSelectedWeek(selectedWeek === i ? null : i)}
          className={`h-8 min-w-0 rounded-md px-1 text-[10px] tabular-nums ${selectedWeek === i ? "bg-hero-foreground/12 font-medium text-hero-foreground" : "text-hero-foreground/55"}`}>
          S{i + 1}<span className="ml-1 text-[8px] opacity-65">{w.start}–{i === 3 ? pace.days : w.start + 6}</span>
        </Button>)}
      </div>
      <p className="mt-1 text-[9px] text-hero-foreground/45">todos os cartões · compras importadas, incluindo estornos</p>
    </section>
  );
}
