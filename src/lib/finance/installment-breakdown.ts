import { isInstallmentPurchase, isParcelasCategory } from "./card-category-trend";
import { MANUAL_USED_LABEL } from "./cards";
import type { CardEntry, Category } from "./types";

interface Totals { total: number; used: number; planned: number; count: number }
interface CategoryGroup extends Totals { id: string; name: string; entries: CardEntry[] }
interface InvoiceGroup extends Totals { id: string; name: string; categories: CategoryGroup[] }
const totals = (entries: CardEntry[]): Totals => ({
  total: entries.reduce((sum, e) => sum + e.amount, 0),
  used: entries.filter((e) => e.status === "usado").reduce((sum, e) => sum + e.amount, 0),
  planned: entries.filter((e) => e.status === "previsto").reduce((sum, e) => sum + e.amount, 0),
  count: entries.length,
});

/** Read-only composition of the same installments shown in the trend, per invoice and original category. */
export function installmentBreakdown(entries: CardEntry[], categories: Category[], month: string, cardId = "all") {
  const matching = entries.filter((e) => e.month === month && (cardId === "all" || e.cardId === cardId)
    && e.description !== MANUAL_USED_LABEL
    && (isInstallmentPurchase(e.description) || isParcelasCategory(categories.find((c) => c.id === e.categoryId)?.name ?? "")));
  const invoices: InvoiceGroup[] = [];
  for (const id of new Set(matching.map((e) => e.cardId))) {
    const cardEntries = matching.filter((e) => e.cardId === id);
    const groups: CategoryGroup[] = [];
    for (const categoryId of new Set(cardEntries.map((e) => e.categoryId ?? "uncategorized"))) {
      const items = cardEntries.filter((e) => (e.categoryId ?? "uncategorized") === categoryId)
        .sort((a, b) => a.description.localeCompare(b.description, "pt-BR"));
      groups.push({ id: categoryId, name: categories.find((c) => c.id === categoryId)?.name ?? "Sem categoria", entries: items, ...totals(items) });
    }
    groups.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "pt-BR"));
    invoices.push({ id, name: categories.find((c) => c.id === id)?.name.replace(/^Cartão\s+/i, "") ?? "Cartão", categories: groups, ...totals(cardEntries) });
  }
  invoices.sort((a, b) => (categories.find((c) => c.id === a.id)?.order ?? 999) - (categories.find((c) => c.id === b.id)?.order ?? 999));
  return { ...totals(matching), invoices };
}