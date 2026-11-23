import type { FinanceState } from "./types";
import { cardCategoryRows } from "./card-category-rows";
import { cardSummary } from "./cards";

export const NO_PLAN_ID = "__sem_plano__";
export const INSTALLMENTS_ID = "__parcelas__";

export interface TrendSeries { id: string; name: string; color: string }
export interface TrendPoint { key: string; past: boolean; total: number; values: Record<string, number> }

/** Compra parcelada: descrição termina em "n/N" (manual "Nome 2/10", "(2/10)" ou CSV "Loja 02/06"). */
export const isInstallmentPurchase = (description: string) => /\d+\s*\/\s*\d+\)?$/.test(description.trim());
export const isParcelasCategory = (name: string) =>
  name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase() === "parcelas";

/**
 * Evolução mensal das categorias do cartão.
 * - "Parcelas" (todo mês): compras registradas como parceladas + gastos na categoria "Parcelas";
 *   esses valores saem da categoria original para não duplicar.
 * - Categorias planejadas: sempre max(planejado, já usado).
 * - Faturas futuras (selecionadas): "Sem planejamento" = ainda cabe;
 *   categorias sem planejamento com gasto usado ganham linha própria.
 * - Demais faturas: "Sem planejamento" = ainda cabe + usado das categorias sem planejamento
 *   + diferença entre o usado total e o usado com categoria.
 */
export function cardCategoryTrend(state: FinanceState, months: string[], current: string, cardId: string | "all" = "all", future?: string[] | string) {
  const isFuture = (k: string) => Array.isArray(future) ? future.includes(k) : (future !== undefined && k >= future);
  const series = new Map<string, TrendSeries>();
  const points: TrendPoint[] = months.map((key) => {
    const fut = isFuture(key);
    const { rows } = cardCategoryRows(state, [key], "planejado", cardId);
    const s = cardSummary(state, key, cardId);
    const values: Record<string, number> = {};
    const gap = Math.max(0, s.used - rows.reduce((t, r) => t + r.used, 0));
    let noPlan = Math.max(0, s.remaining);
    if (!fut) noPlan += gap;
    let parcelas = 0;
    for (const r of rows) {
      const all = isParcelasCategory(r.cat.name);
      let planned = r.planned, used = r.used;
      for (const e of r.entries) {
        if (!all && !isInstallmentPurchase(e.description)) continue;
        parcelas += e.amount;
        if (e.status === "usado") used -= e.amount; else planned -= e.amount;
      }
      if (all) continue;
      const v = Math.max(planned, used);
      if (planned > 0 || (fut && used !== 0)) {
        values[r.cat.id] = (values[r.cat.id] ?? 0) + (planned > 0 ? v : used);
        if (!series.has(r.cat.id)) series.set(r.cat.id, { id: r.cat.id, name: r.cat.name, color: r.cat.color });
      } else noPlan += used;
    }
    if (parcelas !== 0) values[INSTALLMENTS_ID] = parcelas;
    values[NO_PLAN_ID] = noPlan;
    const total = Math.max(s.planned, s.used);
    return { key, past: !fut, total, values };
  });
  const list = [...series.values()].sort((a, b) =>
    points.reduce((t, p) => t + (p.values[b.id] ?? 0), 0) - points.reduce((t, p) => t + (p.values[a.id] ?? 0), 0));
  if (points.some((p) => (p.values[INSTALLMENTS_ID] ?? 0) !== 0)) list.push({ id: INSTALLMENTS_ID, name: "Parcelas", color: "#8b5cf6" });
  list.push({ id: NO_PLAN_ID, name: "Sem planejamento", color: "" });
  return { series: list, points };
}
