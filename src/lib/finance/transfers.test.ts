import { test } from "node:test";
import assert from "node:assert/strict";
import { reconcileTransfers, transferError } from "./transfers";
import type { FinanceState, Transaction } from "./types";
const base = (): FinanceState => ({ accounts: [{ id: "a", name: "A", initialBalance: 1000, color: "" }, { id: "b", name: "B", initialBalance: 200, color: "" }], transactions: [], categories: [], scenarios: [], cardEntries: [] });
const tx: Transaction = { id: "t", type: "transferencia", accountId: "a", toAccountId: "b", amount: 150.25, description: "Transferência", date: "2026-11-09", done: true };
const balances = (s: FinanceState) => s.accounts.map((a) => a.initialBalance);
test("transferência concluída debita origem, credita destino e preserva patrimônio", () => {
  const s = base(), n = reconcileTransfers(s, { ...s, transactions: [tx] }, "now");
  assert.deepEqual(balances(n), [849.75, 350.25]);
  assert.equal(n.accounts.reduce((sum,a) => sum+a.initialBalance, 0), 1200);
  assert.deepEqual(n.accounts.map(a => a.balanceUpdatedAt), ["now", "now"]);
});
test("transferência pendente só afeta saldo ao concluir e desfazer reverte", () => {
  const s = base(), p = reconcileTransfers(s, { ...s, transactions: [{ ...tx, done: false }] }, "now");
  assert.deepEqual(balances(p), [1000, 200]);
  const done = reconcileTransfers(p, { ...p, transactions: p.transactions.map(t => ({ ...t, done: true })) }, "now");
  assert.deepEqual(balances(done), [849.75, 350.25]);
  assert.deepEqual(balances(reconcileTransfers(done, { ...done, transactions: done.transactions.map(t => ({ ...t, done: false })) }, "now")), [1000, 200]);
});
test("editar valor ou inverter contas reconcilia sem débito duplicado", () => {
  const s=base(), done=reconcileTransfers(s,{...s,transactions:[tx]},"now");
  const edited=reconcileTransfers(done,{...done,transactions:done.transactions.map(t=>({...t,amount:50,accountId:"b",toAccountId:"a"}))},"now");
  assert.deepEqual(balances(edited),[1050,150]);
});
test("excluir reverte e restaurar reaplica uma única vez", () => {
  const s=base(), done=reconcileTransfers(s,{...s,transactions:[tx]},"now");
  const removed=reconcileTransfers(done,{...done,transactions:[]},"now");
  assert.deepEqual(balances(removed),[1000,200]);
  const restored=reconcileTransfers(removed,{...removed,transactions:done.transactions},"now");
  assert.deepEqual(balances(restored),[849.75,350.25]);
  assert.deepEqual(balances(reconcileTransfers(restored,restored,"now")),[849.75,350.25]);
});
test("rejeita mesma conta, conta ausente e valor inválido", () => {
  const s=base();
  for (const patch of [{toAccountId:"a"},{toAccountId:"missing"},{amount:0},{amount:-10},{amount:NaN}]) {
    assert.ok(transferError({...tx,...patch},s));
    assert.equal(reconcileTransfers(s,{...s,transactions:[{...tx,...patch}]},"now"),s);
  }
});
test("histórico legado não é reaplicado nem revertido ao excluir", () => {
  const s={...base(),transactions:[tx]};
  assert.deepEqual(balances(reconcileTransfers(s,s,"now")),[1000,200]);
  assert.deepEqual(balances(reconcileTransfers(s,{...s,transactions:[]},"now")),[1000,200]);
});