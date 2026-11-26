import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { invoiceSnapshotTotal, takeInvoiceSnapshot } from "./invoice-snapshot";
import type { FinanceState } from "./types";

const state = {
  accounts: [], scenarios: [],
  categories: [
    { id: "a", name: "A", kind: "despesa", isCard: true, color: "" },
    { id: "b", name: "B", kind: "despesa", isCard: true, color: "" },
  ],
  transactions: [{ id: "t", type: "despesa", categoryId: "a", date: "2026-12-10", amount: 1000 }],
  cardEntries: [
    { id: "u", cardId: "a", month: "2026-12", status: "usado", description: "Valor atual da fatura", amount: 1200 },
    { id: "v", cardId: "b", month: "2026-12", status: "usado", description: "Valor atual da fatura", amount: 300 },
  ],
} as unknown as FinanceState;

describe("fotografia das faturas", () => {
  it("guarda o valor efetivo por cartão e o total sem compensar estouros", () => {
    const snap = takeInvoiceSnapshot(state, ["2026-12"], "2026-11-26T21:41:00Z");
    assert.equal(invoiceSnapshotTotal(snap, "2026-12", "a"), 1200);
    assert.equal(invoiceSnapshotTotal(snap, "2026-12", "b"), 300);
    assert.equal(invoiceSnapshotTotal(snap, "2026-12", "all"), 1500);
  });
  it("a fotografia permanece intacta após alterações e pode ser relida", () => {
    const snap = takeInvoiceSnapshot(state, ["2026-12"], "2026-11-26T21:41:00Z");
    const changed = { ...state, cardEntries: state.cardEntries.map((e) => ({ ...e, amount: e.amount + 100 })) };
    assert.equal(invoiceSnapshotTotal(takeInvoiceSnapshot(changed, ["2026-12"], "agora"), "2026-12", "all"), 1700);
    assert.equal(invoiceSnapshotTotal(JSON.parse(JSON.stringify(snap)), "2026-12", "all"), 1500);
  });
  it("distingue mês não fotografado de fatura zero", () => {
    const snap = takeInvoiceSnapshot(state, ["2027-01"], "agora");
    assert.equal(invoiceSnapshotTotal(snap, "2027-01", "all"), 0);
    assert.equal(invoiceSnapshotTotal(snap, "2026-12", "all"), null);
  });
});