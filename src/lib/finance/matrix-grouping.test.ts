import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { groupMatrixTransactions } from "./matrix-grouping";
import type { Transaction } from "./types";

const tx = (patch: Partial<Transaction>): Transaction => ({
  id: "oct", type: "despesa", description: "IPTU", amount: 200,
  date: "2026-10-10", accountId: "main", ...patch,
});

describe("matrix row grouping", () => {
  test("IPTU in December shares the recurring row for other months without changing records", () => {
    const items = [tx({ groupId: "recurring" }), tx({ id: "nov", date: "2026-11-10", groupId: "recurring" }), tx({ id: "dec", date: "2026-12-10" })];
    const before = structuredClone(items);
    const rows = groupMatrixTransactions(items, new Set());
    assert.equal(rows.size, 1);
    assert.deepEqual([...rows.values()][0]?.map(t => t.date), ["2026-10-10", "2026-11-10", "2026-12-10"]);
    assert.deepEqual(items, before);
  });
  test("same names group despite case, whitespace, installment suffix, account and category differences", () => {
    const rows = groupMatrixTransactions([tx({ description: "  iptu  (1/12)", groupId: "a" }), tx({ id: "dec", description: "IPTU", groupId: "b", accountId: "other", categoryId: "tax" })], new Set());
    assert.equal(rows.size, 1);
    assert.equal([...rows.values()][0]?.length, 2);
  });
  test("identical names in different financial topics stay separate", () => {
    const rows = groupMatrixTransactions([tx({}), tx({ id: "income", type: "receita" }), tx({ id: "card", categoryId: "card" })], new Set(["card"]));
    assert.equal(rows.size, 3);
  });
  test("different names in the same recurrence remain separate", () => {
    assert.equal(groupMatrixTransactions([tx({ groupId: "a" }), tx({ id: "other", description: "IPVA", groupId: "a" })], new Set()).size, 2);
  });
});