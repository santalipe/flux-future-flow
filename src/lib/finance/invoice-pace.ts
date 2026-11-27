import type { CsvPurchase } from "./csv-import";

const daysIn = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();
const previousMonth = (month: string) => {
  const date = new Date(`${month}-01T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() - 1);
  return date.toISOString().slice(0, 7);
};

/** Compare bank purchase dates, not invoice payment dates or app creation timestamps. */
export function invoicePace(current: CsvPurchase[], previous: CsvPurchase[], today: string, importedAt?: string) {
  const dates = current.map((p) => p.date).sort();
  const period = dates.at(-1)?.slice(0, 7);
  if (!period) return null;
  const priorPeriod = previousMonth(period);
  const year = Number(period.slice(0, 4));
  const month = Number(period.slice(5, 7));
  const days = daysIn(year, month);
  const priorDays = daysIn(Number(priorPeriod.slice(0, 4)), Number(priorPeriod.slice(5, 7)));
  let cutoff = period < today.slice(0, 7) ? days : period === today.slice(0, 7) ? Number(today.slice(8, 10)) : 0;
  // Never compare a stale CSV as if it included purchases through today.
  const importDate = importedAt?.slice(0, 10);
  if (importDate?.slice(0, 7) === period) cutoff = Math.min(cutoff, Number(importDate.slice(8, 10)));
  if (cutoff === 0) cutoff = Number(dates.at(-1)?.slice(8, 10)) || 1;
  const sumThrough = (items: CsvPurchase[], limit: string) => items.filter((p) => p.date <= limit).reduce((sum, p) => sum + p.amount, 0);
  const makePoints = (items: CsvPurchase[], target: string, maxDays: number) => Array.from({ length: cutoff + 1 }, (_, day) => {
    if (day === 0) return { day, value: sumThrough(items, `${target}-00`) };
    return { day, value: sumThrough(items, `${target}-${String(Math.min(day, maxDays)).padStart(2, "0")}`) };
  });
  const currentPoints = makePoints(current, period, days);
  const previousPoints = makePoints(previous, priorPeriod, priorDays);
  const total = currentPoints.at(-1)?.value ?? 0;
  const priorTotal = previousPoints.at(-1)?.value ?? 0;
  const delta = total - priorTotal;
  const percent = priorTotal > 0 ? delta / priorTotal * 100 : null;
  const weeks = [1, 8, 15, 22].map((start, index) => {
    const end = Math.min(index === 3 ? days : start + 6, cutoff);
    const weekTotal = (items: CsvPurchase[], target: string, maxDays: number) => end < start ? 0 :
      items.filter((p) => p.date.slice(0, 7) === target && Number(p.date.slice(8, 10)) >= start &&
        Number(p.date.slice(8, 10)) <= Math.min(end, maxDays)).reduce((sum, p) => sum + p.amount, 0);
    return { start, end, current: weekTotal(current, period, days), previous: weekTotal(previous, priorPeriod, priorDays), available: end >= start };
  });
  return { period, priorPeriod, days, cutoff, total, priorTotal, delta, percent, currentPoints, previousPoints, weeks };
}