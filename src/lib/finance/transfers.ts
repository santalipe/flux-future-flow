import type { FinanceState, Transaction } from "./types";
import { withBalanceStamp } from "./account";

export function transferError(t: Pick<Transaction, "accountId" | "toAccountId" | "amount">, state: Pick<FinanceState, "accounts">) {
  if (!Number.isFinite(t.amount) || t.amount <= 0) return "Informe um valor maior que zero.";
  if (!state.accounts.some((a) => a.id === t.accountId)) return "Selecione a conta de origem.";
  if (!state.accounts.some((a) => a.id === t.toAccountId)) return "Selecione a conta de destino.";
  if (t.accountId === t.toAccountId) return "Escolha contas diferentes para origem e destino.";
  return null;
}

/** Reconcilia só transferências alteradas; registros históricos sem marca não são debitados retroativamente. */
export function reconcileTransfers(before: FinanceState, next: FinanceState, now: string): FinanceState {
  const old = new Map(before.transactions.map((t) => [t.id, t]));
  const remaining = new Set(next.transactions.map((t) => t.id));
  const deltas = new Map<string, number>();
  const add = (id: string | undefined, amount: number) => {
    if (id) deltas.set(id, (deltas.get(id) ?? 0) + amount);
  };
  const reverse = (t: Transaction) => {
    if (t.type !== "transferencia" || !t.transferBalanceApplied) return;
    add(t.accountId, t.amount); add(t.toAccountId, -t.amount);
  };
  // Validação atômica antes de alterar qualquer saldo.
  for (const t of next.transactions) {
    if (old.get(t.id) === t || t.type !== "transferencia") continue;
    if (transferError(t, next)) return before;
  }
  const transactions = next.transactions.map((t) => {
    const prev = old.get(t.id);
    if (prev === t) return t;
    if (prev) reverse(prev);
    if (t.type !== "transferencia") return t;
    if (t.done) { add(t.accountId, -t.amount); add(t.toAccountId, t.amount); }
    return { ...t, transferBalanceApplied: Boolean(t.done) };
  });
  for (const t of before.transactions) if (!remaining.has(t.id)) reverse(t);
  return {
    ...next, transactions,
    accounts: next.accounts.map((a) => {
      const delta = deltas.get(a.id) ?? 0;
      return delta === 0 ? a : withBalanceStamp({ ...a, initialBalance: Math.round((a.initialBalance + delta) * 100) / 100 }, now);
    }),
  };
}