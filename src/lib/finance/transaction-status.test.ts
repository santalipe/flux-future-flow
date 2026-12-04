import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { defaultTransactionDone } from "./transaction-status";

const today = "2026-12-04";

describe("status automático pela data do lançamento", () => {
  it("uma data futura começa como não efetuada", () => {
    assert.equal(defaultTransactionDone("2026-12-05", today), false);
  });

  it("a data de hoje começa como já efetuada", () => {
    assert.equal(defaultTransactionDone("2026-12-04", today), true);
  });

  it("uma data passada começa como já efetuada", () => {
    assert.equal(defaultTransactionDone("2026-12-03", today), true);
  });
});
