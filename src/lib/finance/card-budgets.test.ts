import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { cardSummary } from "./cards";
import { cardCategoryRows } from "./card-category-rows";
import { projectMonths, currentDateParts, isoDate } from "./calc";
import type { FinanceState } from "./types";

const now = currentDateParts();
const nextMonth = isoDate(now.year, now.month + 1, 1).slice(0, 7);

function makeState(cardEntries: FinanceState["cardEntries"]): FinanceState {
  return {
    accounts: [{ id: "acc", name: "Conta", initialBalance: 10000, color: "#000", kind: "conta" }],
    categories: [
      { id: "c1", name: "Cartão Nubank", kind: "despesa", color: "#820ad1", isCard: true, order: 0 },
      { id: "c2", name: "Cartão Itaú", kind: "despesa", color: "#f97316", isCard: true, order: 1 },
      { id: "food", name: "Alimentação", kind: "despesa", color: "#ef4444" },
    ],
    transactions: [
      { id: "t1", type: "despesa", description: "Fatura Nubank", amount: 4000, date: `${nextMonth}-10`, categoryId: "c1", accountId: "acc" },
      { id: "t2", type: "despesa", description: "Fatura Itaú", amount: 1000, date: `${nextMonth}-15`, categoryId: "c2", accountId: "acc" },
    ],
    scenarios: [],
    cardEntries,
  };
}

describe("orçamentos compartilhados entre cartões", () => {
  it("gasto em cartão secundário consome o orçamento da categoria e restante vai só para o cartão principal", () => {
    const s = makeState([
      { id: "b1", cardId: "c1", month: nextMonth, categoryId: "food", description: "Alimentação", amount: 1500, status: "previsto" },
      { id: "m1", cardId: "c1", month: nextMonth, description: "Valor atual da fatura", amount: 400, status: "usado" },
      { id: "u1", cardId: "c1", month: nextMonth, categoryId: "food", description: "Padaria", amount: 400, status: "usado", offTotal: true },
      { id: "m2", cardId: "c2", month: nextMonth, description: "Valor atual da fatura", amount: 300, status: "usado" },
      { id: "u2", cardId: "c2", month: nextMonth, categoryId: "food", description: "Restaurante", amount: 300, status: "usado", offTotal: true },
    ]);

    const all = cardSummary(s, nextMonth, "all");
    const primary = cardSummary(s, nextMonth, "c1");
    const secondary = cardSummary(s, nextMonth, "c2");

    assert.equal(all.forecast, 800);
    assert.equal(primary.forecast, 800);
    assert.equal(secondary.forecast, 0);
    assert.equal(primary.simulated, 1200);
    assert.equal(secondary.simulated, 300);

    const rowsAll = cardCategoryRows(s, [nextMonth], "planejado", "all");
    const rowsPrimary = cardCategoryRows(s, [nextMonth], "planejado", "c1");
    const rowsSecondary = cardCategoryRows(s, [nextMonth], "planejado", "c2");
    assert.equal(rowsAll.rows.find((r) => r.cat.id === "food")?.value, 1500);
    assert.equal(rowsPrimary.rows.find((r) => r.cat.id === "food")?.value, 1200);
    assert.equal(rowsSecondary.rows.find((r) => r.cat.id === "food")?.value, 300);
  });

  it("orçamento legado salvo em cartão secundário projeta o restante no cartão principal sem alterar registros", () => {
    const s = makeState([
      { id: "b-old", cardId: "c2", month: nextMonth, categoryId: "food", description: "Mercado antigo", amount: 5000, status: "previsto" },
    ]);
    assert.equal(cardSummary(s, nextMonth, "c2").forecast, 0);
    assert.equal(cardSummary(s, nextMonth, "c1").forecast, 5000);
    assert.equal(cardSummary(s, nextMonth, "c1").effective, 5000);
    // Projeção mensal reflete o estouro no cartão principal (5000) + fatura prevista do Itaú (1000) = 6000
    assert.equal(projectMonths(s)[1]?.despesas, 6000);
  });
});