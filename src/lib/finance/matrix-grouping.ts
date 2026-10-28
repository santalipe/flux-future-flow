import type { Transaction } from "./types";

export type MatrixGroup = "receita" | "despesa" | "fatura" | "investimento";

export const matrixLabel = (description: string) =>
  description.replace(/\s*\(\d+\s*\/\s*\d+\)\s*$/, "").trim().replace(/\s+/g, " ");

export function matrixGroup(t: Transaction, cardIds: ReadonlySet<string>): MatrixGroup {
  if (t.type === "receita") return "receita";
  if (t.type === "investimento") return "investimento";
  return t.type === "despesa" && t.categoryId && cardIds.has(t.categoryId) ? "fatura" : "despesa";
}

/** Row identity is display topic + name, never recurrence, account, or category IDs. */
export function groupMatrixTransactions(items: Transaction[], cardIds: ReadonlySet<string>) {
  const rows = new Map<string, Transaction[]>();
  for (const t of items) {
    const name = matrixLabel(t.description).normalize("NFC").toLocaleLowerCase("pt-BR");
    const key = JSON.stringify([matrixGroup(t, cardIds), name || t.id]);
    const row = rows.get(key);
    if (row) row.push(t);
    else rows.set(key, [t]);
  }
  return rows;
}