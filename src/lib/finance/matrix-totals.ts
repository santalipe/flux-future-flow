import type { Transaction } from "./types";

/** Respect the selected completion filter without changing transaction records. */
export function matrixTotal(items: readonly Transaction[], includeDone: boolean): number {
  return items.reduce((sum, t) => sum + (includeDone || !t.done ? t.amount : 0), 0);
}