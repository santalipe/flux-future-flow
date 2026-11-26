import { cardCategories, cardSummary } from "./cards";
import type { FinanceState } from "./types";

export interface InvoiceSnapshot {
  takenAt: string;
  cards: { id: string; name: string }[];
  totals: Record<string, Record<string, number>>;
}

/** Captura todos os cartões/meses, sem depender dos filtros visuais. */
export function takeInvoiceSnapshot(state: FinanceState, months: string[], takenAt: string): InvoiceSnapshot {
  const cards = cardCategories(state).map(({ id, name }) => ({ id, name }));
  return {
    takenAt,
    cards,
    totals: Object.fromEntries(months.map((month) => [month,
      Object.fromEntries(cards.map((card) => [card.id, cardSummary(state, month, card.id).effective])),
    ])),
  };
}

export function invoiceSnapshotTotal(snapshot: InvoiceSnapshot, month: string, cardId: string): number | null {
  const totals = snapshot.totals[month];
  if (!totals) return null;
  return cardId === "all" ? Object.values(totals).reduce((sum, value) => sum + value, 0) : totals[cardId] ?? 0;
}