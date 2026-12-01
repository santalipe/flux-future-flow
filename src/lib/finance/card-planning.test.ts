import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { cardPlanningComposition, isCardBudget } from "./card-planning";
import { cardSummary } from "./cards";
import type { CardEntry, FinanceState } from "./types";

const entries: CardEntry[] = [
  { id: "budget", cardId: "primary", month: "2027-01", categoryId: "food", description: "Alimentação", amount: 1000, status: "previsto" },
  { id: "pending", cardId: "secondary", month: "2027-01", categoryId: "food", description: "Jantar", amount: 250, status: "previsto", plannedKind: "expense" },
  { id: "used", cardId: "secondary", month: "2027-01", categoryId: "food", description: "Mercado", amount: 400, status: "usado", offTotal: true },
];

describe("composição do planejamento de cartão", () => {
  it("separa orçamento legado de itens individuais ainda não usados sem alterar registros", () => {
    const before = JSON.stringify(entries);
    assert.deepEqual(cardPlanningComposition(entries), { budget: 1000, individual: 250, total: 1250 });
    assert.equal(JSON.stringify(entries), before);
    assert.equal(entries.filter(isCardBudget).length, 1);
  });

  it("soma despesas não usadas ao orçamento e projeta o restante só no principal", () => {
    const state: FinanceState = {
      accounts: [], transactions: [], scenarios: [], cardEntries: entries,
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
    const updated = entries.map((e) => e.id === "pending" ? { ...e, status: "usado" as const } : e);
    assert.deepEqual(cardPlanningComposition(updated), { budget: 1000, individual: 0, total: 1000 });
  });
});