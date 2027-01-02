import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { categoryBudgetAmounts, cardPlanningComposition, invoiceCategoryGroups, isCardBudget } from "./card-planning";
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

describe("agrupamento por categoria na tela de faturas", () => {
  const fullCats: Category[] = [
    { id: "food", name: "Mercado", kind: "despesa", color: "#ef4444" },
    { id: "travel", name: "Viagem", kind: "despesa", color: "#3b82f6" },
  ];
  const monthEntries: CardEntry[] = [
    { id: "b1", cardId: "primary", month: "2027-01", categoryId: "food", description: "Mercado", amount: 1500, status: "previsto", plannedKind: "budget" },
    { id: "u1", cardId: "primary", month: "2027-01", categoryId: "food", description: "Padaria", amount: 400, status: "usado", offTotal: true },
    { id: "u2", cardId: "secondary", month: "2027-01", categoryId: "food", description: "Supermercado", amount: 300, status: "usado", offTotal: true },
    { id: "u3", cardId: "primary", month: "2027-01", categoryId: "travel", description: "Uber", amount: 200, status: "usado", offTotal: true },
    { id: "u4", cardId: "secondary", month: "2027-01", categoryId: "travel", description: "Hotel", amount: 500, status: "usado", offTotal: true },
  ];

  it("na aba do cartão principal, exibe apenas o já usado daquele cartão e mantém o abatimento no restante do orçamento", () => {
    const groups = invoiceCategoryGroups({
      allMonthEntries: monthEntries,
      categories: fullCats,
      activeFilter: "primary",
      primaryCardId: "primary",
    });
    const food = groups.find((g) => g.key === "food")!;
    const travel = groups.find((g) => g.key === "travel")!;

    assert.equal(food.used, 400);
    assert.equal(food.otherUsed, 300);
    assert.equal(food.consumed, 700);
    assert.equal(food.remaining, 800);

    assert.equal(travel.used, 200);
    assert.equal(travel.otherUsed, 0);
    assert.equal(travel.consumed, 200);
    assert.equal(travel.remaining, 0);
  });

  it("na aba de cartão secundário e em Todas, mantém os totais coerentes com o recorte", () => {
    const secondary = invoiceCategoryGroups({
      allMonthEntries: monthEntries,
      categories: fullCats,
      activeFilter: "secondary",
      primaryCardId: "primary",
    });
    assert.equal(secondary.find((g) => g.key === "food")?.used, 300);
    assert.equal(secondary.find((g) => g.key === "food")?.remaining, 0);
    assert.equal(secondary.find((g) => g.key === "travel")?.used, 500);

    const all = invoiceCategoryGroups({
      allMonthEntries: monthEntries,
      categories: fullCats,
      activeFilter: "all",
      primaryCardId: "primary",
    });
    assert.equal(all.find((g) => g.key === "food")?.used, 700);
    assert.equal(all.find((g) => g.key === "food")?.remaining, 800);
    assert.equal(all.find((g) => g.key === "travel")?.used, 700);
  });
});
describe("edição direta do orçamento", () => {
  it("altera somente orçamentos do mês sem mudar despesas individuais, usadas ou outros meses", () => {
    const data = [...entries, { ...entries[0]!, id: "feb", month: "2027-02" }];
    const before = JSON.stringify(data);
    assert.deepEqual(categoryBudgetAmounts(data, cats, "2027-01", "food", 1250.99), [{ id: "budget", amount: 1250.99 }]);
    assert.equal(JSON.stringify(data), before);
    assert.deepEqual(categoryBudgetAmounts(data, cats, "2027-01", "subs", 100), []);
  });
  it("permite reduzir, zerar e aumentar um orçamento composto de vários registros com centavos", () => {
    const data = [entries[0]!, { ...entries[0]!, id: "second", amount: 200 }];
    for (const amount of [0, 50.99, 1400.25]) {
      const updates = categoryBudgetAmounts(data, cats, "2027-01", "food", amount);
      assert.equal(Math.round(updates.reduce((sum, e) => sum + e.amount, 0) * 100), Math.round(amount * 100));
      assert.ok(updates.every((e) => e.amount >= 0));
    }
  });
});
