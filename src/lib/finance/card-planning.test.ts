import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { cardPlanningComposition, isCardBudget } from "./card-planning";
import { cardSummary } from "./cards";
import type { CardEntry, Category, FinanceState } from "./types";

const cats: Pick<Category, "id" | "name">[] = [
  { id: "food", name: "Mercado" },
  { id: "subs", name: "Assinaturas" },
];

const entries: CardEntry[] = [
  { id: "budget", cardId: "primary", month: "2027-01", categoryId: "food", description: "Mercado", amount: 1000, status: "previsto" },
  { id: "legacy-recurring", cardId: "primary", month: "2027-01", categoryId: "subs", description: "Spotify", amount: 31.9, status: "previsto", groupId: "g-spotify" },
  { id: "legacy-uncat", cardId: "primary", month: "2027-01", description: "Seguro residência", amount: 50, status: "previsto" },
  { id: "pending", cardId: "secondary", month: "2027-01", categoryId: "food", description: "Jantar", amount: 250, status: "previsto", plannedKind: "expense" },
  { id: "used", cardId: "secondary", month: "2027-01", categoryId: "food", description: "Mercado", amount: 400, status: "usado", offTotal: true },
];

describe("composição do planejamento de cartão", () => {
  it("preserva gastos legados com nome próprio como itens individuais e mantém orçamentos por nome da categoria", () => {
    const before = JSON.stringify(entries);
    const foodEntries = entries.filter((e) => e.categoryId === "food");
    assert.deepEqual(cardPlanningComposition(foodEntries, cats), { budget: 1000, individual: 250, total: 1250 });
    assert.deepEqual(cardPlanningComposition(entries, cats), { budget: 1000, individual: 331.9, total: 1331.9 });
    assert.equal(JSON.stringify(entries), before);
    assert.deepEqual(entries.filter((e) => isCardBudget(e, cats)).map((e) => e.id), ["budget"]);
    assert.equal(isCardBudget(entries[1]!, cats), false);
    assert.equal(isCardBudget(entries[2]!, cats), false);
  });

  it("respeita plannedKind explícito mesmo quando a descrição difere ou coincide com a categoria", () => {
    const customBudget: CardEntry = {
      id: "b-custom", cardId: "primary", month: "2027-01", categoryId: "food",
      description: "Mercado mês", amount: 800, status: "previsto", plannedKind: "budget",
    };
    const sameNameExpense: CardEntry = {
      id: "e-same", cardId: "primary", month: "2027-01", categoryId: "food",
      description: "Mercado", amount: 150, status: "previsto", plannedKind: "expense",
    };
    assert.equal(isCardBudget(customBudget, cats), true);
    assert.equal(isCardBudget(sameNameExpense, cats), false);
  });

  it("soma despesas não usadas ao orçamento e projeta o restante só no principal", () => {
    const state: FinanceState = {
      accounts: [], transactions: [], scenarios: [], cardEntries: entries.filter((e) => e.categoryId === "food"),
      categories: [
        { id: "primary", name: "Principal", isCard: true, kind: "despesa", color: "", order: 0 },
        { id: "secondary", name: "Segundo", isCard: true, kind: "despesa", color: "", order: 1 },
      ],
    };
    assert.equal(cardSummary(state, "2027-01", "primary").forecast, 850);
    assert.equal(cardSummary(state, "2027-01", "secondary").forecast, 0);
    assert.equal(cardSummary(state, "2027-01", "all").forecast, 850);
  });

  it("ao marcar um item como usado, ele deixa de somar ao planejamento individual", () => {
    const foodEntries = entries.filter((e) => e.categoryId === "food");
    const updated = foodEntries.map((e) => e.id === "pending" ? { ...e, status: "usado" as const } : e);
    assert.deepEqual(cardPlanningComposition(updated, cats), { budget: 1000, individual: 0, total: 1000 });
  });
});