import type { Category, Transaction } from "./types";

export interface CashHistoryFilters {
  search: string;
  type: "all" | "despesa" | "receita";
  status: "all" | "done" | "pending";
  account: string;
  category: string;
  from: string;
  to: string;
}

export const emptyCashHistoryFilters: CashHistoryFilters = {
  search: "", type: "all", status: "all", account: "all", category: "all", from: "", to: "",
};

/** Activity time is separate from the transaction's scheduled financial date. */
export function cashActivityStamp(t: Transaction): string {
  const stamps = [t.createdAt, t.done ? t.doneAt : undefined]
    .filter((s): s is string => Boolean(s && Number.isFinite(Date.parse(s))));
  return stamps.sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? "";
}

export function cashHistoryRows(transactions: Transaction[], categories: Category[], filters: CashHistoryFilters): Transaction[] {
  const query = filters.search.trim().toLocaleLowerCase("pt-BR");
  return transactions.filter(t => {
    if (t.type !== "despesa" && t.type !== "receita") return false;
    if (t.scenarioId || categories.some(c => c.id === t.categoryId && c.isCard)) return false;
    if (filters.type !== "all" && t.type !== filters.type) return false;
    if (filters.status === "done" && !t.done || filters.status === "pending" && t.done) return false;
    if (filters.account !== "all" && t.accountId !== filters.account) return false;
    if (filters.category === "none" ? Boolean(t.categoryId) : filters.category !== "all" && t.categoryId !== filters.category) return false;
    if (query && !`${t.description} ${t.notes ?? ""}`.toLocaleLowerCase("pt-BR").includes(query)) return false;
    // The period refers to activity, not the due date. Unknown legacy dates stay unknown.
    const stamp = cashActivityStamp(t);
    const day = stamp.includes("T") ? new Date(stamp).toLocaleDateString("en-CA") : stamp.slice(0, 10);
    return !(filters.from && (!day || day < filters.from) || filters.to && (!day || day > filters.to));
  }).sort((a, b) => cashActivityStamp(b).localeCompare(cashActivityStamp(a)) || b.date.localeCompare(a.date));
}

export function cashStampLabel(stamp?: string): string {
  if (!stamp || !Number.isFinite(Date.parse(stamp))) return "data e hora não registradas";
  if (!stamp.includes("T")) return `${stamp.split("-").reverse().join("/")} · hora não registrada`;
  return new Date(stamp).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** New confirmations record the action's time, never the scheduled due date. */
export function cashCompletionStamp(done: boolean, now: string): string | undefined {
  return done ? now : undefined;
}