import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { matrixNetWorthSeries, netWorthByMonth } from "./matrix-net-worth";
import { currentDateParts, isoDate } from "./calc";
import type { FinanceState } from "./types";

const base = currentDateParts();
const key = (offset: number) => isoDate(base.year, base.month + offset, 1).slice(0, 7);

const state: FinanceState = {
  accounts: [{ id: "main", name: "Conta", initialBalance: 1000, color: "#000" }],
  categories: [],
  scenarios: [],
  cardEntries: [],
  transactions: [
    { id: "in", type: "receita", description: "Salário", amount: 500, date: `${key(0)}-05`, accountId: "main" },
    { id: "out", type: "despesa", description: "Aluguel", amount: 200, date: `${key(1)}-10`, accountId: "main" },
    // Já abatido do saldo informado: não pode mexer na projeção.
    { id: "done", type: "despesa", description: "Feira", amount: 999, date: `${key(0)}-08`, accountId: "main", done: true },
  ],
};

describe("matrix projected net worth", () => {
  test("starts from the informed balance and accumulates the pending flows", () => {
    const map = netWorthByMonth(state);
    assert.equal(map.get(key(0)), 1500);
    assert.equal(map.get(key(1)), 1300);
  });

  test("aligns with the matrix columns and leaves months outside the projection empty", () => {
    const series = matrixNetWorthSeries(state, [key(-1), key(0), key(1), key(2)]);
    assert.deepEqual(series, [null, 1500, 1300, 1300]);
  });
});
