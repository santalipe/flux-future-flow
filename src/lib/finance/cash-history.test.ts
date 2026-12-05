import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { cashHistoryRows, cashStampLabel, cashCompletionStamp, emptyCashHistoryFilters } from "./cash-history";
import type { Transaction } from "./types";

const base: Transaction = { id: "expense", type: "despesa", description: "Aluguel", amount: 1500, accountId: "a", date: "2027-01-10", createdAt: "2026-12-04T23:41:00Z", done: false };
const income: Transaction = { ...base, id: "income", type: "receita", description: "Salário", accountId: "b", done: true, doneAt: "2026-12-05T12:30:00Z" };

describe("histórico à vista", () => {
  it("inclui despesas e receitas efetuadas ou pendentes, mas não transferências, investimentos, faturas ou cenários", () => {
    const rows = cashHistoryRows([base, income, { ...base, id: "transfer", type: "transferencia" }, { ...base, id: "invest", type: "investimento" }, { ...base, id: "card", categoryId: "card" }, { ...base, id: "scenario", scenarioId: "s" }], [{ id: "card", name: "Cartão", kind: "despesa", color: "", isCard: true }], emptyCashHistoryFilters);
    assert.deepEqual(rows.map(t => t.id), ["income", "expense"]);
  });
  it("filtra tipo, status, conta e busca", () => {
    assert.deepEqual(cashHistoryRows([base, income], [], { ...emptyCashHistoryFilters, type: "despesa", status: "pending", account: "a", search: "alug" }).map(t => t.id), ["expense"]);
    assert.equal(cashHistoryRows([base, income], [], { ...emptyCashHistoryFilters, status: "done", account: "a" }).length, 0);
  });
  it("filtra o período da ação sem usar a data futura do lançamento", () => {
    assert.deepEqual(cashHistoryRows([base, income], [], { ...emptyCashHistoryFilters, from: "2026-12-05", to: "2026-12-05" }).map(t => t.id), ["income"]);
    assert.equal(cashHistoryRows([base], [], { ...emptyCashHistoryFilters, from: "2027-01-01" }).length, 0);
  });
  it("filtra categoria e sem categoria", () => {
    const categorized = { ...base, id: "food", categoryId: "food" };
    assert.deepEqual(cashHistoryRows([base, categorized], [], { ...emptyCashHistoryFilters, category: "food" }).map(t => t.id), ["food"]);
    assert.deepEqual(cashHistoryRows([base, categorized], [], { ...emptyCashHistoryFilters, category: "none" }).map(t => t.id), ["expense"]);
  });
  it("não inventa horário para registros antigos", () => {
    assert.equal(cashStampLabel("2026-12-04"), "04/12/2026 · hora não registrada");
    assert.equal(cashStampLabel(), "data e hora não registradas");
  });
  it("grava a hora completa ao confirmar e limpa ao reabrir", () => {
    assert.equal(cashCompletionStamp(true, "2026-12-04T23:41:00Z"), "2026-12-04T23:41:00Z");
    assert.equal(cashCompletionStamp(false, "2026-12-04T23:41:00Z"), undefined);
  });
});