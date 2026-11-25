import type { CardEntry, Category, FinanceState } from "./types";
import { cardCategories, cardSummary } from "./cards";

export type CardCatMode = "usado" | "planejado";

export interface CardCatRow {
  cat: Category;
  planned: number;
  used: number;
  /** Valor exibido conforme o modo: usado, ou max(planejado, usado). */
  value: number;
  entries: CardEntry[];
}

/**
 * Categorias de consumo das faturas nos meses (YYYY-MM) informados.
 * `unassigned` fecha a conta com o total da fatura:
 * - usado: total já usado das faturas − usado atribuído às categorias;
 * - planejado: fatura prevista − soma de max(planejado, usado) das categorias.
 */
export function cardCategoryRows(
  state: FinanceState,
  months: string[],
  mode: CardCatMode,
  cardId: string | "all" = "all",
) {
  const keys = new Set(months);
  const map = new Map<string, CardCatRow>();
  for (const e of state.cardEntries) {
    if (!keys.has(e.month) || !e.categoryId) continue;
    if (cardId !== "all" && e.cardId !== cardId) continue;
    const cat = state.categories.find((c) => c.id === e.categoryId);
    if (!cat || cat.isCard) continue;
    const r = map.get(cat.id) ?? { cat, planned: 0, used: 0, value: 0, entries: [] as CardEntry[] };
    if (e.status === "usado") r.used += e.amount;
    else r.planned += e.amount;
    r.entries.push(e);
    map.set(cat.id, r);
  }
  const rows = [...map.values()].map((r) => ({
    ...r,
    value: mode === "usado" ? r.used : Math.max(r.planned, r.used),
    entries: [...r.entries].sort((a, b) => b.amount - a.amount),
  }));
  rows.sort((a, b) => b.value - a.value);

  let invoiceUsed = 0;
  let invoiceEffective = 0;
  const cards = cardCategories(state);
  const inScope = cardId === "all" ? cards.length > 0 : cards.some((c) => c.id === cardId);
  if (inScope) {
    for (const m of keys) {
      const s = cardSummary(state, m, cardId);
      invoiceUsed += s.used;
      invoiceEffective += s.effective;
    }
  }
  const assigned = rows.reduce((s, r) => s + r.value, 0);
  const unassigned = Math.max(0, (mode === "usado" ? invoiceUsed : invoiceEffective) - assigned);
  // Parte do "sem categoria" já gasta (usado total − usado atribuído); o resto é planejamento futuro.
  const usedAssigned = rows.reduce((s, r) => s + r.used, 0);
  const unassignedUsed = Math.min(unassigned, Math.max(0, invoiceUsed - usedAssigned));
  const unassignedFuture = unassigned - unassignedUsed;
  return { rows, unassigned, unassignedUsed, unassignedFuture, total: assigned + unassigned };
}
