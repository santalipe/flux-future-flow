import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { useBrlShort } from "@/lib/finance/money";
import { csvBucket, readCsvHistory, type CsvHistory } from "@/lib/finance/csv-history";
import { invoicePace } from "@/lib/finance/invoice-pace";
import { usePrivacy } from "@/lib/finance/privacy";

const localDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const priorMonth = (month: string) => {
  const date = new Date(`${month}-01T12:00:00`);
  date.setMonth(date.getMonth() - 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
};
const monthLabel = (month: string) => new Date(`${month}-01T12:00:00`).toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");

/** Read-only comparison of imported purchases; no manual totals or category duplication. */
export function InvoicePace({ cardId, firstCardId, month, color }: { cardId: string; firstCardId: string; month: string; color?: string }) {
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
  const current = csvBucket(history, cardId, month, firstCardId);
  const previous = csvBucket(history, cardId, priorMonth(month), firstCardId);
  const pace = useMemo(() => invoicePace(current.purchases, previous.purchases, localDate(new Date()), current.importedAt),
    [current.purchases, previous.purchases, current.importedAt]);
  if (!pace) return null;
  const hasPrevious = previous.purchases.length > 0;
  const week = selectedWeek === null ? undefined : pace.weeks[selectedWeek];
  const value = week?.current ?? pace.total;
  const priorValue = week?.previous ?? pace.priorTotal;
  const difference = value - priorValue;
  const percent = priorValue > 0 ? difference / priorValue * 100 : null;
  const points = [...pace.currentPoints, ...pace.previousPoints];
  const min = Math.min(0, ...points.map((p) => p.value));
  const max = Math.max(1, ...points.map((p) => p.value));
  const x = (day: number) => 4 + day / pace.days * 322;
  const y = (amount: number) => 42 - (amount - min) / (max - min) * 34;
  const trend = (series: typeof pace.currentPoints, prior = false) => {
    const path = series.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.day)},${y(p.value)}`).join(" ");
    const end = series.at(-1);
    return (
      <svg
        key={`${month}-${prior ? "prev" : "curr"}`}
        viewBox="0 0 330 48"
        preserveAspectRatio="none"
        style={prior || !color ? undefined : { color }}
        className={`invoice-pace-line h-12 w-full overflow-visible ${prior ? "invoice-pace-line-prior text-hero-foreground/48" : "text-primary"}`}
        aria-hidden="true"
      >
        {week && <rect x={x(week.start - 1)} y="0" width={Math.max(0, x(week.end) - x(week.start - 1))} height="48" className="fill-hero-foreground/6" />}
        {[7, 14, 21].map((day) => <line key={day} x1={x(day)} x2={x(day)} y1="3" y2="46" stroke="currentColor" strokeOpacity="0.18" strokeDasharray="2 4" />)}
        <line x1="4" x2="326" y1={y(0)} y2={y(0)} stroke="currentColor" strokeOpacity="0.14" />
        {end && <path d={`${path} L${x(end.day)},${y(0)} L4,${y(0)} Z`} fill="currentColor" fillOpacity={prior ? "0.05" : "0.1"} />}
        <path d={path} fill="none" stroke="currentColor" strokeWidth={prior ? "1.7" : "2.3"} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        {end && !prior && <circle cx={x(end.day)} cy={y(end.value)} r="5.5" fill="currentColor" fillOpacity="0.22" />}
        {end && <circle cx={x(end.day)} cy={y(end.value)} r={prior ? "2.6" : "2.8"} fill="currentColor" />}
        <line x1={x(pace.cutoff)} x2={x(pace.cutoff)} y1="3" y2="46" stroke="currentColor" strokeOpacity="0.32" strokeDasharray="1 3" />
      </svg>
    );
  };
  return (
    <section aria-label="Ritmo de compras do CSV" className="mx-3 mt-2 border-t border-hero-foreground/10 pt-3 pb-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[11px] font-medium text-hero-foreground/75">ritmo de compras · CSV</h3>
          <p className="mt-0.5 text-[10px] tabular-nums text-hero-foreground/55">
            {week ? `dias ${week.start}–${week.end}` : `até ${String(pace.cutoff).padStart(2, "0")}/${pace.period.slice(5, 7)}`}
          </p>
        </div>
        {hasPrevious && (
          <div className="shrink-0 text-right">
            <p className={`text-sm font-semibold tabular-nums ${difference > 0 ? "text-hero-expense" : difference < 0 ? "text-hero-income" : "text-hero-foreground/70"}`}>
              {privacy ? "•••" : percent === null ? brl(difference) : `${percent > 0 ? "+" : ""}${percent.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}
            </p>
            <p className="text-[9px] text-hero-foreground/55">{difference > 0 ? "acima" : difference < 0 ? "abaixo" : "igual"} no mesmo período</p>
          </div>
        )}
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-2 text-[10px] text-hero-foreground/65">
        <span>atual · fatura {monthLabel(month)}</span><span className="text-xs font-semibold tabular-nums text-hero-foreground">{brl(value)}</span>
      </div>
      {trend(pace.currentPoints)}
      {hasPrevious ? <>
        <div className="mt-1 flex items-baseline justify-between gap-2 text-[10px] text-hero-foreground/55">
          <span>anterior · fatura {monthLabel(priorMonth(month))}</span><span className="text-xs tabular-nums">{brl(priorValue)}</span>
        </div>
        {trend(pace.previousPoints, true)}
      </> : <p className="my-3 text-[10px] text-hero-foreground/55">Sem CSV da fatura anterior para comparar.</p>}
      <div className="mt-1 grid grid-cols-4 gap-1">
        {pace.weeks.map((w, i) => <Button key={w.start} variant="ghost" size="sm" disabled={!w.available} aria-pressed={selectedWeek === i}
          aria-label={`Semana ${i + 1}: dias ${w.start} a ${w.end}`} onClick={() => setSelectedWeek(selectedWeek === i ? null : i)}
          className={`h-8 min-w-0 rounded-md px-1 text-[10px] tabular-nums ${selectedWeek === i ? "bg-hero-foreground/12 font-medium text-hero-foreground" : "text-hero-foreground/55"}`}>
          S{i + 1}<span className="ml-1 text-[8px] opacity-65">{w.start}–{i === 3 ? pace.days : w.start + 6}</span>
        </Button>)}
      </div>
      <p className="mt-1 text-[9px] text-hero-foreground/45">{current.importedAt ? `CSV atualizado em ${new Date(current.importedAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} · ` : ""}compras importadas, incluindo estornos</p>
    </section>
  );
}