import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { cardCategoryRows } from "./card-category-rows";
import type { FinanceState } from "./types";

const state = {
  accounts: [],
  scenarios: [],
  categories: [
    { id: "card", name: "Cartão", kind: "despesa", color: "#000", isCard: true },
    { id: "card2", name: "Cartão 2", kind: "despesa", color: "#333", isCard: true },
    { id: "mer", name: "Mercado", kind: "despesa", color: "#111" },
    { id: "res", name: "Restaurante", kind: "despesa", color: "#222" },
  ],
  transactions: [
    { id: "t", type: "despesa", description: "Fatura", amount: 1000, categoryId: "card", accountId: "a", date: "2026-12-10" },
    { id: "t2", type: "despesa", description: "Fatura 2", amount: 200, categoryId: "card2", accountId: "a", date: "2026-11-10" },
  ],
  cardEntries: [
    { id: "m", cardId: "card", month: "2026-12", description: "Valor atual da fatura", amount: 400, status: "usado" },
    { id: "p1", cardId: "card", month: "2026-12", categoryId: "mer", description: "p", amount: 300, status: "previsto" },
    { id: "u1", cardId: "card", month: "2026-12", categoryId: "mer", description: "u", amount: 100, status: "usado", offTotal: true },
    { id: "p2", cardId: "card", month: "2026-12", categoryId: "res", description: "p", amount: 100, status: "previsto" },
    { id: "u2", cardId: "card", month: "2026-12", categoryId: "res", description: "u", amount: 150, status: "usado", offTotal: true },
    { id: "m2", cardId: "card2", month: "2026-11", description: "Valor atual da fatura", amount: 200, status: "usado" },
    { id: "p3", cardId: "card2", month: "2026-11", categoryId: "res", description: "p", amount: 100, status: "previsto" },
  ],
} as unknown as FinanceState;

describe("cardCategoryRows", () => {
  it("planejado usa o maior entre planejado e usado por categoria", () => {
    const r = cardCategoryRows(state, ["2026-12"], "planejado");
    assert.equal(r.rows.find((x) => x.cat.id === "mer")!.value, 300);
    assert.equal(r.rows.find((x) => x.cat.id === "res")!.value, 150);
  });
  it("planejado: sem categoria fecha com a fatura prevista", () => {
    const r = cardCategoryRows(state, ["2026-12"], "planejado");
    assert.equal(r.unassigned, 550);
    assert.equal(r.total, 1000);
  });
  it("usado: sem categoria = total usado − usado atribuído", () => {
    const r = cardCategoryRows(state, ["2026-12"], "usado");
    assert.equal(r.unassigned, 150);
    assert.equal(r.total, 400);
  });
});

describe("cardCategoryRows · filtro por cartão", () => {
  it("traz só as categorias do cartão escolhido", () => {
    const r = cardCategoryRows(state, ["2026-11"], "planejado", "card2");
    assert.equal(r.rows.some((x) => x.cat.id === "mer"), false);
    assert.equal(r.rows.find((x) => x.cat.id === "res")!.value, 100);
  });
  it("fecha o sem categoria só com a fatura do cartão escolhido", () => {
    const r = cardCategoryRows(state, ["2026-11", "2026-12"], "planejado", "card2");
    // card2 em 2026-11 tem usado 200 + previsto 100 = simulado 300 > previsto 200
    assert.equal(r.unassigned, 200);
    assert.equal(r.total, 300);
  });
  it("sem filtro continua somando todos os cartões", () => {
    assert.equal(cardCategoryRows(state, ["2026-12"], "planejado").total, 1000);
  });
});
