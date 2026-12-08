import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { plannedCardEntryCopy } from "./card-entry-clone";
import { cardPlanningComposition, invoiceCategoryGroups } from "./card-planning";
import { cardSummary, MANUAL_USED_LABEL } from "./cards";
import type { CardEntry, FinanceState } from "./types";

const extra: CardEntry = {
  id: "eleventh", cardId: "secondary", categoryId: "subs", month: "2027-01",
  description: "Assinatura extra", amount: 29.9, status: "usado", offTotal: true,
  groupId: "csv:purchase", purchaseDate: "2026-12-08", purchaseTime: "10:30",
  createdAt: "2026-12-08T13:30:00Z",
};
const state: FinanceState = {
  accounts: [], transactions: [], scenarios: [],
  categories: [
    { id: "primary", name: "Principal", kind: "despesa", color: "", isCard: true, order: 0 },
    { id: "secondary", name: "Segundo", kind: "despesa", color: "", isCard: true, order: 1 },
    { id: "subs", name: "Assinaturas", kind: "despesa", color: "" },
  ],
  cardEntries: [
    ...Array.from({ length: 10 }, (_, i): CardEntry => ({
      id: `subscription-${i}`, cardId: "primary", categoryId: "subs", month: "2027-01",
      description: `Assinatura ${i + 1}`, amount: 20, status: "previsto", plannedKind: "expense",
    })),
    extra,
  ],
};

describe("cópia prevista por swipe", () => {
  it("a 11ª assinatura aumenta o planejamento pelo mesmo valor e recompõe o restante sem duplicar o gasto", () => {
    const copy = plannedCardEntryCopy(extra);
    assert.ok(copy);
    const after = { ...state, cardEntries: [...state.cardEntries, { ...copy, id: "copy" }] };
    assert.equal(cardPlanningComposition(state.cardEntries, state.categories).total, 200);
    assert.equal(cardPlanningComposition(after.cardEntries, state.categories).total, 229.9);
    const groups = invoiceCategoryGroups({ allMonthEntries: after.cardEntries, categories: state.categories, activeFilter: "all", primaryCardId: "primary" });
    assert.equal(groups[0]?.used, 29.9);
    assert.equal(groups[0]?.remaining, 200);
    assert.equal(cardSummary(after, "2027-01", "primary").forecast, 200);
    assert.equal(cardSummary(after, "2027-01", "secondary").forecast, 0);
    assert.equal(cardSummary(after, "2027-01", "secondary").used, cardSummary(state, "2027-01", "secondary").used);
    assert.equal(cardSummary(after, "2027-01", "secondary").planned, cardSummary(state, "2027-01", "secondary").planned);
  });

  it("mantém descrição, centavos, cartão e mês sem copiar identidade, CSV ou repetição nem alterar o original", () => {
    const before = JSON.stringify(extra);
    assert.deepEqual(plannedCardEntryCopy(extra), {
      cardId: "secondary", categoryId: "subs", month: "2027-01", description: "Assinatura extra",
      amount: 29.9, status: "previsto", plannedKind: "expense", offTotal: true,
    });
    assert.equal(JSON.stringify(extra), before);
  });

  it("não clona previstos, estornos, valores inválidos, uso manual ou itens sem categoria", () => {
    for (const entry of [
      { ...extra, status: "previsto" as const }, { ...extra, amount: -29.9 },
      { ...extra, amount: 0 }, { ...extra, amount: NaN },
      { ...extra, description: MANUAL_USED_LABEL }, { ...extra, categoryId: "" },
    ]) assert.equal(plannedCardEntryCopy(entry), null);
  });
});