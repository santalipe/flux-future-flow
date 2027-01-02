import type { CardEntry, Category } from "./types";
import { MANUAL_USED_LABEL } from "./cards";

const normalize = (value: string) => value.trim().toLocaleLowerCase("pt-BR");

/**
 * Distingue orçamentos de categoria das despesas individuais ainda não usadas.
 * Em registros legados (sem `plannedKind`), só é orçamento quando a descrição
 * coincide com o nome da categoria (ou "Orçamento"); demais itens previstos
 * (ex.: assinaturas, parcelas, repetições mensais) seguem como gastos individuais.
 */
export function isCardBudget(
  entry: CardEntry,
  categories: readonly Pick<Category, "id" | "name">[],
): boolean {
  if (entry.status !== "previsto") return false;
  if (entry.plannedKind === "budget") return true;
  if (entry.plannedKind === "expense") return false;
  const desc = normalize(entry.description);
  if (desc === "orçamento") return true;
  if (!entry.categoryId) return false;
  const cat = categories.find((c) => c.id === entry.categoryId);
  return !!cat && normalize(cat.name) === desc;
}

export function cardPlanningComposition(
  entries: CardEntry[],
  categories: readonly Pick<Category, "id" | "name">[],
) {
  let budget = 0;
  let individual = 0;
  for (const entry of entries) {
    if (entry.status !== "previsto") continue;
    if (isCardBudget(entry, categories)) budget += entry.amount;
    else individual += entry.amount;
  }
  return { budget, individual, total: budget + individual };
}

export interface InvoiceCategoryGroup {
  key: string;
  title: string;
  color: string;
  planned: number;
  /** Valor já usado estritamente no recorte ativo (cartão selecionado ou todos). */
  used: number;
  /** Valor consumido por outros cartões em categorias com orçamento compartilhado. */
  otherUsed: number;
  /** Consumo considerado contra o orçamento compartilhado (used + otherUsed quando planejada no principal). */
  consumed: number;
  remaining: number;
  total: number;
  items: CardEntry[];
}

/**
 * Agrupa os lançamentos do mês por categoria na tela de faturas.
 * - Nas abas individuais de cartão, `used` reflete apenas os gastos daquele cartão.
 * - No cartão principal, categorias com orçamento (`planned > 0`) abatem o consumo de
 *   todos os cartões no cálculo de `remaining` e `consumed`, sem somar outros cartões em `used`.
 */
export function invoiceCategoryGroups({
  allMonthEntries,
  categories,
  activeFilter,
  primaryCardId,
}: {
  allMonthEntries: readonly CardEntry[];
  categories: readonly Category[];
  activeFilter: string;
  primaryCardId?: string;
}): InvoiceCategoryGroup[] {
  const isPrimary = !!primaryCardId && activeFilter === primaryCardId;
  const isSecondary = activeFilter !== "all" && !isPrimary;
  const listed = allMonthEntries.filter((e) => {
    if (e.description === MANUAL_USED_LABEL) return false;
    if (activeFilter === "all") return true;
    if (isPrimary) return e.status === "previsto" || e.cardId === primaryCardId;
    return e.cardId === activeFilter && e.status === "usado";
  });

  const usedAllByCat = new Map<string, number>();
  for (const e of allMonthEntries) {
    if (e.status !== "usado" || e.description === MANUAL_USED_LABEL) continue;
    const key = e.categoryId && categories.some((c) => c.id === e.categoryId) ? e.categoryId : "uncategorized";
    usedAllByCat.set(key, (usedAllByCat.get(key) ?? 0) + e.amount);
  }

  const map = new Map<string, InvoiceCategoryGroup>();
  for (const e of listed) {
    const cat = e.categoryId ? categories.find((c) => c.id === e.categoryId) : undefined;
    const key = cat?.id ?? "uncategorized";
    const title = cat?.name ?? "Sem categoria";
    const g = map.get(key) ?? {
      key,
      title,
      color: cat?.color ?? "#94a3b8",
      planned: 0,
      used: 0,
      otherUsed: 0,
      consumed: 0,
      remaining: 0,
      total: 0,
      items: [],
    };
    if (e.status === "usado") g.used += e.amount;
    else g.planned += e.amount;
    g.items.push(e);
    map.set(key, g);
  }

  const list = [...map.values()];
  for (const g of list) {
    const allUsed = usedAllByCat.get(g.key) ?? g.used;
    if (isPrimary && g.planned > 0) {
      g.otherUsed = allUsed - g.used;
      g.consumed = allUsed;
      g.remaining = Math.max(0, g.planned - g.consumed);
      g.total = Math.max(g.planned, g.used);
    } else if (isSecondary) {
      g.otherUsed = 0;
      g.consumed = g.used;
      g.remaining = 0;
      g.total = g.used;
    } else {
      g.otherUsed = 0;
      g.consumed = g.used;
      g.remaining = Math.max(0, g.planned - g.used);
      g.total = Math.max(g.planned, g.used);
    }
    // Ordem dos itens: primeiro alfabética; em caso de empate, previsto antes de já gasto.
    g.items.sort(
      (a, b) =>
        a.description.localeCompare(b.description, "pt-BR", { sensitivity: "base" }) ||
        (a.status === b.status ? 0 : a.status === "previsto" ? -1 : 1),
    );
  }

  // Planejadas primeiro, depois as sem planejamento (separadas por uma linha sutil).
  return list.sort((a, b) => Number(b.planned > 0) - Number(a.planned > 0) || b.total - a.total || a.title.localeCompare(b.title));
}
/** Ajusta somente orçamentos do mês, preservando itens individuais e demais meses. */
export function categoryBudgetAmounts(entries: readonly CardEntry[], categories: readonly Pick<Category, "id" | "name">[], month: string, categoryId: string, amount: number) {
  let remaining = Math.max(0, Math.round(amount * 100));
  const budgets = entries.filter((e) => e.month === month && e.categoryId === categoryId && isCardBudget(e, categories));
  return budgets.map((entry, index) => {
    const cents = index === budgets.length - 1 ? remaining : Math.min(remaining, Math.max(0, Math.round(entry.amount * 100)));
    remaining -= cents;
    return { id: entry.id, amount: cents / 100 };
  });
}
