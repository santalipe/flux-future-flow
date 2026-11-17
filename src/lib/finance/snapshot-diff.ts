import { projectMonths } from "./calc";
import type { FinanceState } from "./types";

/** Item que compõe o saldo acumulado numa fotografia: valor com sinal, já no mês em que conta. */
export type SnapItem = { k: string; name: string; month: string; v: number };
export const START_MONTH = "início";

/** Tudo que forma a projeção: saldos das contas + lançamentos pendentes de cada mês. */
export function snapshotItems(state: FinanceState): SnapItem[] {
  const items: SnapItem[] = state.accounts.map((a) => ({
    k: `acc:${a.id}`, name: a.name, month: START_MONTH, v: Number(a.initialBalance) || 0,
  }));
  for (const m of projectMonths(state)) {
    for (const t of m.transactions) {
      const amt = Number(t.amount) || 0;
      const v = t.type === "receita" ? amt : t.type === "despesa" || t.type === "investimento" ? -amt : 0;
      if (!v) continue;
      items.push({ k: `tx:${t.id}@${m.label}`, name: t.description || "Sem descrição", month: m.label, v });
    }
  }
  return items;
}

export type ItemChange = { k: string; name: string; month: string; before: number; after: number; delta: number; kind: "novo" | "removido" | "alterado" };

/** Itens que mudaram entre a foto e agora; a soma dos deltas de um mês é o "mudou no mês". */
export function diffSnapshotItems(before: SnapItem[], after: SnapItem[]): ItemChange[] {
  const map = new Map<string, ItemChange>();
  const add = (i: SnapItem, side: "before" | "after") => {
    const c = map.get(i.k) ?? { k: i.k, name: i.name, month: i.month, before: 0, after: 0, delta: 0, kind: "alterado" as const };
    c[side] += i.v;
    if (side === "after") c.name = i.name;
    map.set(i.k, c);
  };
  before.forEach((i) => add(i, "before"));
  const seenBefore = new Set(map.keys());
  after.forEach((i) => add(i, "after"));
  const seenAfter = new Set(after.map((i) => i.k));
  const out: ItemChange[] = [];
  for (const c of map.values()) {
    c.delta = c.after - c.before;
    if (Math.abs(c.delta) < 0.005) continue;
    c.kind = !seenBefore.has(c.k) ? "novo" : !seenAfter.has(c.k) ? "removido" : "alterado";
    out.push(c);
  }
  return out.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
}
