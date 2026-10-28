import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { matrixTotal } from "./matrix-totals";
import type { Transaction } from "./types";

const items: Transaction[] = [
  { id: "pending", type: "despesa", description: "IPTU", amount: 200, date: "2026-10-10", accountId: "main" },
  { id: "done", type: "despesa", description: "IPTU", amount: 150, date: "2026-10-20", accountId: "main", done: true },
];

describe("matrix completion totals", () => {
  test("selected completed entries contribute to monthly and row subtotals without changing their status", () => {
    const before = structuredClone(items);
    assert.equal(matrixTotal(items, true), 350);
    assert.equal(matrixTotal(items.filter(t => t.done), true), 150);
    assert.deepEqual(items, before);
  });
  test("completed entries do not contribute when hidden", () => {
    assert.equal(matrixTotal(items, false), 200);
    assert.equal(matrixTotal(items.filter(t => t.done), false), 0);
  });
});