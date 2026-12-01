import type { CardEntry, Category } from "./types";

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