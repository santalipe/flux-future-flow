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
  const cards = cardCategories(state);
  const primaryCardId = cards[0]?.id;
  const activeCardIds = new Set(cards.map((c) => c.id));
  const isPrimary = cardId !== "all" && cardId === primaryCardId;
  const isSecondary = cardId !== "all" && cardId !== primaryCardId;
  const map = new Map<string, CardCatRow>();
  const ensureRow = (cat: Category) => {
    let r = map.get(cat.id);
    if (!r) {
      r = { cat, planned: 0, used: 0, value: 0, entries: [] };
      map.set(cat.id, r);
    }
    return r;
  };
  // Para o cartão principal, o planejado restante por categoria/mês considera o gasto de todos os cartões.
  const sharedMonthCat = new Map<string, { cat: Category; budget: number; usedAll: number; budgetEntries: CardEntry[] }>();
  for (const e of state.cardEntries) {
    if (!keys.has(e.month) || !e.categoryId || !activeCardIds.has(e.cardId)) continue;
    const cat = state.categories.find((c) => c.id === e.categoryId);
    if (!cat || cat.isCard) continue;
    if (cardId === "all") {
      const r = ensureRow(cat);
      if (e.status === "usado") r.used += e.amount;
      else r.planned += e.amount;
      r.entries.push(e);
    } else if (isSecondary) {
      if (e.cardId !== cardId || e.status !== "usado") continue;
      const r = ensureRow(cat);
      r.used += e.amount;
      r.entries.push(e);
    } else if (isPrimary) {
      const mk = `${e.month}|${cat.id}`;
      const b = sharedMonthCat.get(mk) ?? { cat, budget: 0, usedAll: 0, budgetEntries: [] };
      if (e.status === "previsto") {
        b.budget += e.amount;
        b.budgetEntries.push(e);
      } else {
        b.usedAll += e.amount;
      }
      sharedMonthCat.set(mk, b);
      if (e.cardId === cardId && e.status === "usado") {
        const r = ensureRow(cat);
        r.used += e.amount;
        r.entries.push(e);
      }
    }
  }
  if (isPrimary) {
    for (const b of sharedMonthCat.values()) {
      const rem = Math.max(0, b.budget - b.usedAll);
      if (rem <= 0 && !map.has(b.cat.id) && b.budgetEntries.length === 0) continue;
      const r = ensureRow(b.cat);
      r.planned += rem;
      for (const be of b.budgetEntries) r.entries.push(be);
    }
    for (const r of map.values()) {
      // No cartão principal, o planejado projetado é o já usado dele + restante compartilhado.
      if (r.planned > 0) r.planned += r.used;
    }
  }
  const rows = [...map.values()].map((r) => ({
    ...r,
    value: mode === "usado" ? r.used : (isSecondary ? r.used : Math.max(r.planned, r.used)),
    entries: [...r.entries].sort((a, b) => b.amount - a.amount),
  }));
  rows.sort((a, b) => b.value - a.value);

  let invoiceUsed = 0;
  let invoiceEffective = 0;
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
