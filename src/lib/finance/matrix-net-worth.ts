import { projectMonths } from "./calc";
import type { FinanceState } from "./types";

/**
 * Patrimônio projetado no fim de cada mês ("YYYY-MM").
 * Vem da mesma projeção usada no card inicial e na página de Evolução,
 * então os números batem em todos os lugares.
 */
export function netWorthByMonth(state: FinanceState): Map<string, number> {
  const map = new Map<string, number>();
  for (const m of projectMonths(state)) {
    map.set(`${m.year}-${String(m.month + 1).padStart(2, "0")}`, m.saldoFinal);
  }
  return map;
}

/**
 * Série alinhada às colunas da matriz.
 * `null` quando o mês está fora da janela de projeção (ex.: mês passado).
 */
export function matrixNetWorthSeries(state: FinanceState, months: string[]): (number | null)[] {
  const map = netWorthByMonth(state);
  return months.map((m) => map.get(m) ?? null);
}
