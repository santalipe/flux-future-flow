import type { Account } from "./types";

/** Marca o momento em que o saldo da conta passou a valer. */
export function withBalanceStamp<T extends object>(account: T, now: string): T & Pick<Account, "balanceUpdatedAt"> {
  return { ...account, balanceUpdatedAt: now };
}

/**
 * Aplica um patch à conta e registra a data/hora do saldo.
 * Só mudanças de saldo (initialBalance) atualizam o carimbo.
 */
export function patchAccount(account: Account, patch: Partial<Account>, now: string): Account {
  const next = { ...account, ...patch };
  return "initialBalance" in patch ? withBalanceStamp(next, now) : next;
}
