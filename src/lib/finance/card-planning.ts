import type { CardEntry } from "./types";

/** Registros previstos legados continuam sendo orçamentos, sem reclassificar o histórico. */
export function isCardBudget(entry: CardEntry): boolean {
  return entry.status === "previsto" && entry.plannedKind !== "expense";
}

export function cardPlanningComposition(entries: CardEntry[]) {
  let budget = 0;
  let individual = 0;
  for (const entry of entries) {
    if (entry.status !== "previsto") continue;
    if (isCardBudget(entry)) budget += entry.amount;
    else individual += entry.amount;
  }
  return { budget, individual, total: budget + individual };
}