import type { CardEntry } from "./types";
import { MANUAL_USED_LABEL } from "./cards";

/** Copy only the selected purchase into this invoice's individual planning. */
export function plannedCardEntryCopy(entry: CardEntry): Omit<CardEntry, "id"> | null {
  if (entry.status !== "usado" || !entry.categoryId || entry.description === MANUAL_USED_LABEL ||
      !Number.isFinite(entry.amount) || entry.amount <= 0) return null;
  return {
    cardId: entry.cardId,
    categoryId: entry.categoryId,
    month: entry.month,
    description: entry.description,
    amount: entry.amount,
    status: "previsto",
    plannedKind: "expense",
    offTotal: true,
  };
}