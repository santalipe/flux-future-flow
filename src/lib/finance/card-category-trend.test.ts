import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { cardCategoryTrend, futureStart, INSTALLMENTS_ID, NO_PLAN_ID } from "./card-category-trend";
import type { FinanceState } from "./types";

const state = {
  accounts: [], scenarios: [],
  categories: [
    { id: "card", name: "Cartão", kind: "despesa", color: "#000", isCard: true },
    { id: "mer", name: "Mercado", kind: "despesa", color: "#111" },
    { id: "lazer", name: "Lazer", kind: "despesa", color: "#222" },
  ],
  transactions: [
    { id: "t1", type: "despesa", description: "Fatura", amount: 1000, categoryId: "card", accountId: "a", date: "2026-12-10" },
  ],
  cardEntries: [
    { id: "a1", cardId: "card", month: "2026-10", description: "Valor atual da fatura", amount: 500, status: "usado" },
    { id: "a2", cardId: "card", month: "2026-10", categoryId: "mer", description: "p", amount: 300, status: "previsto" },
    { id: "a3", cardId: "card", month: "2026-10", categoryId: "mer", description: "u", amount: 250, status: "usado", offTotal: true },
    { id: "a4", cardId: "card", month: "2026-10", categoryId: "lazer", description: "u", amount: 100, status: "usado", offTotal: true },
    { id: "b1", cardId: "card", month: "2026-12", categoryId: "mer", description: "p", amount: 400, status: "previsto" },
    { id: "b2", cardId: "card", month: "2026-12", categoryId: "lazer", description: "u", amount: 50, status: "usado", offTotal: true },
  ],
} as unknown as FinanceState;

describe("cardCategoryTrend", () => {
  const { points } = cardCategoryTrend(state, ["2026-10", "2026-12"], "2026-11", "all", ["2026-12"]);
  it("fatura não futura: diferença e sem planejamento somam em Sem planejamento", () => {
    assert.equal(points[0].values.mer, 300); // max(planejado, usado)
    assert.equal(points[0].values[INSTALLMENTS_ID], undefined);
    assert.equal(points[0].values[NO_PLAN_ID], 250); // 100 lazer + 150 diferença
    assert.equal(points[0].total, 500);
  });
  it("mês futuro: sem planejamento inclui o ainda cabe", () => {
    assert.equal(points[1].values.mer, 400);
    assert.equal(points[1].values.lazer, 50); // gasto já usado ganha linha própria
    assert.equal(points[1].values[NO_PLAN_ID], 600); // ainda cabe da fatura
    assert.equal(points[1].total, 1000);
  });
});

describe("parcelas e meses futuros", () => {
  const st = { ...state, cardEntries: [...state.cardEntries,
    { id: "c1", cardId: "card", month: "2027-01", description: "Valor atual da fatura", amount: 300, status: "usado" },
    { id: "c2", cardId: "card", month: "2027-01", categoryId: "mer", description: "p", amount: 400, status: "previsto" },
  ] } as unknown as FinanceState;
  it("futuro começa após o último CSV", () => {
    assert.equal(futureStart("2026-11", ["2026-12"]), "2027-01");
    assert.equal(futureStart("2026-11", []), "2027-01");
  });
  it("usado sem categoria vira Parcelas em toda fatura", () => {
    const { points, series } = cardCategoryTrend(st, ["2026-12", "2027-01"], "2026-11", "all", "2027-01");
    assert.equal(points[1].values[INSTALLMENTS_ID], 300);
    assert.equal(points[0].values[INSTALLMENTS_ID], undefined); // dezembro sem usado manual
    assert.ok(series.some((s) => s.name === "Parcelas"));
  });
  it("usado manual sem categoria: Parcelas só em fatura futura", () => {
    const s2 = { ...state, cardEntries: [{ id: "m", cardId: "card", month: "2026-09", description: "Valor atual da fatura", amount: 700, status: "usado" }] } as unknown as FinanceState;
    const { points } = cardCategoryTrend(s2, ["2026-09"], "2026-11");
    assert.equal(points[0].values[INSTALLMENTS_ID], undefined);
    assert.equal(points[0].values[NO_PLAN_ID], 700); // não futura: diferença vai para Sem planejamento
    const f = cardCategoryTrend(s2, ["2026-09"], "2026-11", "all", ["2026-09"]);
    assert.equal(f.points[0].values[INSTALLMENTS_ID], 700);
  });
});

describe("compra parcelada no cartão", () => {
  const s = {
    ...state,
    cardEntries: [1, 2, 3].map((i) => ({
      id: `f${i}`, cardId: "card", month: `2027-0${i}`, categoryId: "lazer", groupId: "g1",
      description: `Freios ${i}/3`, amount: 100, status: "usado", offTotal: true,
    })),
  } as unknown as FinanceState;
  it("cada mês mostra a parcela na própria categoria", () => {
    const { points } = cardCategoryTrend(s, ["2027-01", "2027-02", "2027-03"], "2026-11", "all", "2027-01");
    assert.deepEqual(points.map((p) => p.values.lazer), [100, 100, 100]);
  });
  it("parcela usada entra no já usado da fatura", async () => {
    const { cardSummary } = await import("./cards");
    assert.equal(cardSummary(s, "2027-02", "card").used, 100);
  });
});
