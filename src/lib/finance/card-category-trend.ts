import type { FinanceState } from "./types";
import { cardCategoryRows } from "./card-category-rows";
import { cardSummary } from "./cards";

export const NO_PLAN_ID = "__sem_plano__";

export interface TrendSeries { id: string; name: string; color: string }
export interface TrendPoint { key: string; past: boolean; total: number; values: Record<string, number> }

/**
 * Evolução mensal das categorias do cartão.
 * - Meses passados: valor usado; categorias sem planejamento + sem categoria viram "Sem planejamento".
 * - Mês atual e futuros: max(planejado, usado); sem planejamento + "ainda cabe" viram "Sem planejamento".
 * A barra de fundo é o total das faturas do mês.
 */
export function cardCategoryTrend(state: FinanceState, months: string[], current: string, cardId: string | "all" = "all") {
  const series = new Map<string, TrendSeries>();
  const points: TrendPoint[] = months.map((key) => {
    const past = key < current;
    const { rows, unassigned } = cardCategoryRows(state, [key], past ? "usado" : "planejado", cardId);
    const values: Record<string, number> = {};
    let noPlan = unassigned;
    for (const r of rows) {
      if (r.planned > 0) {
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
  list.push({ id: NO_PLAN_ID, name: "Sem planejamento", color: "" });
  return { series: list, points };
}
