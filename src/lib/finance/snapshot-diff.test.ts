import { test } from "node:test";
import assert from "node:assert/strict";
import { diffSnapshotItems } from "./snapshot-diff";

test("mudanças explicam a variação: novo, removido e alterado", () => {
  const before = [
    { k: "acc:1", name: "Conta", month: "início", v: 1000 },
    { k: "tx:a@dez", name: "Aluguel", month: "dez", v: -500 },
    { k: "tx:b@dez", name: "Bônus", month: "dez", v: 300 },
  ];
  const after = [
    { k: "acc:1", name: "Conta", month: "início", v: 1000 },
    { k: "tx:a@dez", name: "Aluguel", month: "dez", v: -650 },
    { k: "tx:c@jan", name: "Viagem", month: "jan", v: -200 },
  ];
  const d = diffSnapshotItems(before, after);
  assert.deepEqual(d.map((c) => [c.name, c.kind, c.delta]), [
    ["Bônus", "removido", -300], ["Viagem", "novo", -200], ["Aluguel", "alterado", -150],
  ]);
  assert.equal(d.reduce((s, c) => s + c.delta, 0), -650);
});
