import { isInstallmentPurchase, isParcelasCategory } from "./card-category-trend";
import { MANUAL_USED_LABEL } from "./cards";
import type { CardEntry, Category } from "./types";

interface Totals { total: number; used: number; planned: number; count: number }
interface CategoryGroup extends Totals { id: string; name: string; entries: CardEntry[] }
const totals = (entries: CardEntry[]): Totals => ({
  total: entries.reduce((sum, e) => sum + e.amount, 0),
  used: entries.filter((e) => e.status === "usado").reduce((sum, e) => sum + e.amount, 0),
  planned: entries.filter((e) => e.status === "previsto").reduce((sum, e) => sum + e.amount, 0),
  count: entries.length,
});

/** Read-only composition of the same installments shown in the trend, grouped only by original category. */
export function installmentBreakdown(entries: CardEntry[], categories: Category[], month: string, cardId = "all") {
  const matching = entries.filter((e) => e.month === month && (cardId === "all" || e.cardId === cardId)
    && e.description !== MANUAL_USED_LABEL
    && (isInstallmentPurchase(e.description) || isParcelasCategory(categories.find((c) => c.id === e.categoryId)?.name ?? "")));
  const groups: CategoryGroup[] = [];
  for (const categoryId of new Set(matching.map((e) => e.categoryId ?? "uncategorized"))) {
    const items = matching.filter((e) => (e.categoryId ?? "uncategorized") === categoryId)
      .sort((a, b) => a.description.localeCompare(b.description, "pt-BR"));
    groups.push({ id: categoryId, name: categories.find((c) => c.id === categoryId)?.name ?? "Sem categoria", entries: items, ...totals(items) });
  }
  groups.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "pt-BR"));
  return { ...totals(matching), categories: groups };
}
