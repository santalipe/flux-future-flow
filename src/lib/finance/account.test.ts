import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { patchAccount, withBalanceStamp } from "./account";
import type { Account } from "./types";

const base: Account = {
  id: "acc-1",
  name: "Nubank",
  initialBalance: 1000,
  color: "#8a05be",
  kind: "conta",
};

describe("carimbo de saldo da conta", () => {
  it("mudar o saldo registra a data e hora da atualização", () => {
    const next = patchAccount(base, { initialBalance: 2500 }, "2026-11-02T21:06:00.000Z");
    assert.equal(next.initialBalance, 2500);
    assert.equal(next.balanceUpdatedAt, "2026-11-02T21:06:00.000Z");
  });

  it("mudar só o nome não altera a data e hora do saldo", () => {
    const stamped: Account = { ...base, balanceUpdatedAt: "2026-10-01T10:00:00.000Z" };
    const next = patchAccount(stamped, { name: "Nubank UV" }, "2026-11-02T21:06:00.000Z");
    assert.equal(next.name, "Nubank UV");
    assert.equal(next.balanceUpdatedAt, "2026-10-01T10:00:00.000Z");
  });

  it("registrar o saldo de uma conta nova guarda o momento", () => {
    const next = withBalanceStamp(base, "2026-11-02T21:06:00.000Z");
    assert.equal(next.balanceUpdatedAt, "2026-11-02T21:06:00.000Z");
    assert.equal(next.name, "Nubank");
  });
});
