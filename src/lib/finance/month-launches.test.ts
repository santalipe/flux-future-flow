import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { monthsWithLaunches } from "./calc";
import type { FinanceState, Transaction } from "./types";

let n = 0;
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++n}`,
  type: "despesa",
  description: "x",
  amount: 10,
  date: "2026-01-10",
  accountId: "a1",
  ...over,
});

const state = (transactions: Transaction[], scenarios: FinanceState["scenarios"] = []): FinanceState => ({
  accounts: [],
  categories: [],
  transactions,
  scenarios,
  cardEntries: [],
});

describe("monthsWithLaunches", () => {
  it("leaves out months without any transaction", () => {
    const m = monthsWithLaunches(state([tx({ date: "2026-03-05" })]), "all", 2026);
    assert.equal(m.has(0), false); // janeiro vazio
    assert.equal(m.has(2), true); // março
  });

  it("counts a month whose only transaction is done, but not as pending", () => {
    const s = state([tx({ date: "2026-01-10", done: true })]);
    assert.equal(monthsWithLaunches(s, "all", 2026).has(0), true);
    assert.equal(monthsWithLaunches(s, "pending", 2026).has(0), false);
  });

  it("pending skips transfers and finished items", () => {
    const s = state([
      tx({ date: "2026-02-01", type: "transferencia" }),
      tx({ date: "2026-03-01", type: "despesa", done: true }),
      tx({ date: "2026-04-01", type: "receita" }),
      tx({ date: "2026-05-01", type: "despesa" }),
    ]);
    assert.deepEqual([...monthsWithLaunches(s, "pending", 2026)], [3, 4]);
  });

  it("expense months ignore income and transfers", () => {
    const s = state([
      tx({ date: "2026-02-01", type: "transferencia" }),
      tx({ date: "2026-04-01", type: "receita" }),
      tx({ date: "2026-05-01", type: "despesa" }),
    ]);
    assert.deepEqual([...monthsWithLaunches(s, "expense", 2026)], [4]);
  });

  it("ignores transactions of a disabled scenario", () => {
    const t = tx({ date: "2026-06-01", scenarioId: "s1" });
    const off = state([t], [{ id: "s1", name: "x", enabled: false, color: "#000" }]);
    assert.equal(monthsWithLaunches(off, "all", 2026).has(5), false);
    const on = state([t], [{ id: "s1", name: "x", enabled: true, color: "#000" }]);
    assert.equal(monthsWithLaunches(on, "all", 2026).has(5), true);
  });
});
