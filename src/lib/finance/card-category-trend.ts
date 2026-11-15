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
 * - Meses passados: valor usado; categorias sem planejamento + sem categoria viram "Sem planejamento".
 * - Mês atual e futuros: max(planejado, usado); sem planejamento + "ainda cabe" viram "Sem planejamento".
 * A barra de fundo é o total das faturas do mês.
 */
export function cardCategoryTrend(state: FinanceState, months: string[], current: string, cardId: string | "all" = "all", futureFrom?: string) {
  const from = futureFrom ?? futureStart(current, []);
  const series = new Map<string, TrendSeries>();
  const points: TrendPoint[] = months.map((key) => {
    const past = key < current;
    const future = key >= from;
    const { rows, unassigned } = cardCategoryRows(state, [key], past ? "usado" : "planejado", cardId);
    const s0 = cardSummary(state, key, cardId);
    const values: Record<string, number> = {};
    let noPlan = unassigned;
    // Meses futuros: o já usado sem categoria (parcelas lançadas) vira "Parcelas".
    const installments = future ? Math.max(0, s0.used - rows.reduce((t, r) => t + r.used, 0)) : 0;
    if (installments > 0) {
      values[INSTALLMENTS_ID] = installments;
      noPlan = Math.max(0, noPlan - installments);
    }
    for (const r of rows) {
      // Meses atuais/futuros: categoria com gasto já usado (ex.: parcela) ganha linha própria.
      if (r.planned > 0 || (!past && r.used !== 0)) {
        values[r.cat.id] = (values[r.cat.id] ?? 0) + r.value;
        if (!series.has(r.cat.id)) series.set(r.cat.id, { id: r.cat.id, name: r.cat.name, color: r.cat.color });
      } else noPlan += r.value;
    }
    values[NO_PLAN_ID] = noPlan;
    const s = cardSummary(state, key, cardId);
    const total = past ? s.used : Math.max(s.planned, s.used);
    return { key, past, total, values };
  });
  const list = [...series.values()].sort((a, b) =>
    points.reduce((t, p) => t + (p.values[b.id] ?? 0), 0) - points.reduce((t, p) => t + (p.values[a.id] ?? 0), 0));
  if (points.some((p) => (p.values[INSTALLMENTS_ID] ?? 0) > 0)) list.push({ id: INSTALLMENTS_ID, name: "Parcelas", color: "#8b5cf6" });
  list.push({ id: NO_PLAN_ID, name: "Sem planejamento", color: "" });
  return { series: list, points };
}
