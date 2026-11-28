import type { CsvPurchase } from "./csv-import";

export type PaceInvoice = { month: string; purchases: CsvPurchase[]; importedAt?: string };
const daysIn = (period: string) => new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(5, 7)), 0)).getUTCDate();
const shiftMonth = (month: string, offset: number) => {
  const date = new Date(`${month}-01T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
};
const purchasePeriod = (invoice: PaceInvoice) => invoice.purchases.map((p) => p.date).sort().at(-1)?.slice(0, 7);

/** Equal-weight historical invoice mean, aligned by bank purchase day, never financial records. */
export function invoicePace(invoices: PaceInvoice[], month: string, today: string) {
  const current = invoices.find((invoice) => invoice.month === month);
  const purchases = current?.purchases ?? [];
  const historical = invoices.filter((invoice) => invoice.month < month && invoice.purchases.reduce((sum, p) => sum + p.amount, 0) !== 0);
  const nearest = historical.at(-1);
  const nearestPeriod = nearest ? purchasePeriod(nearest) : undefined;
  const offset = nearest && nearestPeriod ? (Number(nearestPeriod.slice(0, 4)) - Number(nearest.month.slice(0, 4))) * 12 + Number(nearestPeriod.slice(5, 7)) - Number(nearest.month.slice(5, 7)) : -1;
  const period = (current ? purchasePeriod(current) : undefined) ?? shiftMonth(month, offset);
  const days = daysIn(period);
  let cutoff = period < today.slice(0, 7) ? days : period === today.slice(0, 7) ? Number(today.slice(8, 10)) : 0;
  const importDate = current?.importedAt?.slice(0, 10);
  if (importDate?.slice(0, 7) === period) cutoff = Math.min(cutoff, Number(importDate.slice(8, 10)));
  if (cutoff === 0 && purchases.length) cutoff = Number(purchases.map((p) => p.date).sort().at(-1)?.slice(8, 10)) || 1;
  const series = (items: CsvPurchase[], target: string, length: number) => Array.from({ length: length + 1 }, (_, day) => ({
    day,
    value: items.filter((p) => p.date <= `${target}-${String(Math.min(day, daysIn(target))).padStart(2, "0")}`).reduce((sum, p) => sum + p.amount, 0),
  }));
  const historicalSeries = historical.map((invoice) => series(invoice.purchases, purchasePeriod(invoice) ?? invoice.month, days));
  const benchmarkPoints = Array.from({ length: days + 1 }, (_, day) => ({ day, value: historicalSeries.length ? historicalSeries.reduce((sum, points) => sum + (points[day]?.value ?? 0), 0) / historicalSeries.length : 0 }));
  const currentPoints = purchases.length ? series(purchases, period, cutoff) : [];
  const total = currentPoints.at(-1)?.value ?? 0;
  const benchmarkTotal = benchmarkPoints[purchases.length ? cutoff : days]?.value ?? 0;
  const weeks = [1, 8, 15, 22].map((start, index) => {
    const end = Math.min(index === 3 ? days : start + 6, cutoff);
    const available = end >= start && purchases.length > 0;
    const weekly = (points: { day: number; value: number }[]) => available ? (points[end]?.value ?? 0) - (points[start - 1]?.value ?? 0) : 0;
    return { start, end, current: weekly(currentPoints), benchmark: weekly(benchmarkPoints), available };
  });
  return { period, days, cutoff, total, benchmarkTotal, benchmarkCount: historical.length, currentPoints, benchmarkPoints, weeks, hasCurrent: purchases.length > 0, importedAt: current?.importedAt };
}

/** The home analysis covers this invoice month and the next two, including year rollover. */
export function invoicePaceMonths(today: string) {
  return [0, 1, 2].map((offset) => shiftMonth(today.slice(0, 7), offset));
}
