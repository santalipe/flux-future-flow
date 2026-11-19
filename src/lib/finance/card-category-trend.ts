import type { FinanceState } from "./types";
import { cardCategoryRows } from "./card-category-rows";
import { cardSummary } from "./cards";

export const NO_PLAN_ID = "__sem_plano__";
export const INSTALLMENTS_ID = "__parcelas__";

/** Primeiro mês "futuro": o seguinte ao último mês com CSV importado; sem CSV, dois meses após o atual. */
export function futureStart(current: string, csvMonths: string[]): string {
  const add = (k: string, n: number) => { const [y, m] = k.split("-").map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
  const last = [...csvMonths].sort().pop();
  return last && last >= current ? add(last, 1) : add(current, 2);
}

export interface TrendSeries { id: string; name: string; color: string }
export interface TrendPoint { key: string; past: boolean; total: number; values: Record<string, number> }

/**
 * Evolução mensal das categorias do cartão.
 * - Categorias planejadas: sempre max(planejado, já usado).
 * - Faturas futuras (selecionadas): "Sem planejamento" = ainda cabe; já usado sem categoria = "Parcelas";
 *   categorias sem planejamento com gasto usado ganham linha própria.
 * - Demais faturas: "Sem planejamento" = ainda cabe + usado das categorias sem planejamento
 *   + diferença entre o usado total e o usado com categoria.
 */
export function cardCategoryTrend(state: FinanceState, months: string[], current: string, cardId: string | "all" = "all", future?: string[] | string) {
  const isFuture = (k: string) => Array.isArray(future) ? future.includes(k) : k >= (future ?? futureStart(current, []));
  const series = new Map<string, TrendSeries>();
  const points: TrendPoint[] = months.map((key) => {
    const fut = isFuture(key);
    const { rows } = cardCategoryRows(state, [key], "planejado", cardId);
    const s = cardSummary(state, key, cardId);
    const values: Record<string, number> = {};
    const gap = Math.max(0, s.used - rows.reduce((t, r) => t + r.used, 0));
    let noPlan = Math.max(0, s.remaining);
    if (fut) { if (gap > 0) values[INSTALLMENTS_ID] = gap; }
    else noPlan += gap;
    for (const r of rows) {
      const v = Math.max(r.planned, r.used);
      if (r.planned > 0 || (fut && r.used !== 0)) {
        values[r.cat.id] = (values[r.cat.id] ?? 0) + (r.planned > 0 ? v : r.used);
        if (!series.has(r.cat.id)) series.set(r.cat.id, { id: r.cat.id, name: r.cat.name, color: r.cat.color });
      } else noPlan += r.used;
    }
    values[NO_PLAN_ID] = noPlan;
    const total = Math.max(s.planned, s.used);
    return { key, past: !fut, total, values };
  });
  const list = [...series.values()].sort((a, b) =>
    points.reduce((t, p) => t + (p.values[b.id] ?? 0), 0) - points.reduce((t, p) => t + (p.values[a.id] ?? 0), 0));
  if (points.some((p) => (p.values[INSTALLMENTS_ID] ?? 0) > 0)) list.push({ id: INSTALLMENTS_ID, name: "Parcelas", color: "#8b5cf6" });
  list.push({ id: NO_PLAN_ID, name: "Sem planejamento", color: "" });
  return { series: list, points };
}
