import type { CardEntry, Category, FinanceState } from "./types";
import { currentDateParts, horizonEndRel, splitRelMonth } from "./calc";

/** Descrição reservada do valor de fatura lançado direto no cartão. */
export const MANUAL_USED_LABEL = "Valor atual da fatura";

export const monthKey = (year: number, month: number) =>
  `${year}-${String(month + 1).padStart(2, "0")}`;

export const currentMonthKey = () => {
  const { year, month } = currentDateParts();
  return monthKey(year, month);
};

/** Fatura do mês atual é paga no mês seguinte. */
export const nextMonthKey = () => {
  const { year, month } = currentDateParts();
  return month === 11 ? monthKey(year + 1, 0) : monthKey(year, month + 1);
};

/** Meses do mês atual até dezembro de 2027. */
export function cardMonthOptions() {
  const { year, month } = currentDateParts();
  const end = horizonEndRel(year);
  return Array.from({ length: Math.max(1, end - month + 1) }, (_, i) => {
    const rel = month + i;
    const real = splitRelMonth(year, rel);
    return { key: monthKey(real.year, real.month), month: real.month, year: real.year, rel };
  });
}

export interface CardSummary {
  card: Category | null;
  /** Valor da fatura lançado na aba Faturas. */
  planned: number;
  used: number;
  forecast: number;
  /** % de atingimento do previsto pelo já usado */
  attainmentPct: number;
  /** used + forecast */
  simulated: number;
  /** planned - simulated (positivo = folga) */
  remaining: number;
  usedPct: number;
  simulatedPct: number;
  entries: CardEntry[];
}

export function cardCategories(state: FinanceState): Category[] {
  return state.categories
    .filter((c) => c.isCard)
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
}

/** Fatura lançada (despesas oficiais) de um cartão no mês. */
export function plannedInvoice(state: FinanceState, cardId: string, month: string): number {
  return state.transactions
    .filter((t) =>
      t.type === "despesa"
      && !t.scenarioId
      && t.categoryId === cardId
      && t.date.slice(0, 7) === month)
    .reduce((s, t) => s + t.amount, 0);
}

/** Parcela de compra parcelada (série manual "n/N"), não vinda do CSV. */
export function isInstallmentEntry(e: CardEntry): boolean {
  return !!e.groupId && !e.groupId.startsWith("csv:") && /\d+\/\d+$/.test(e.description.trim());
}

/** Entra no "já usado" da fatura: lançamento manual do total ou parcela marcada como usada. */
export function countsAsUsed(e: CardEntry): boolean {
  return e.status === "usado" && (!e.offTotal || isInstallmentEntry(e));
}

export function cardSummary(
  state: FinanceState,
  month: string,
  cardId: string | "all",
): CardSummary {
  const cards = cardCategories(state);
  const ids = cardId === "all" ? cards.map((c) => c.id) : [cardId];
  const idSet = new Set(ids);
  const cardOrder = new Map(cards.map((c, i) => [c.id, i]));
  const planned = ids.reduce((s, id) => s + plannedInvoice(state, id, month), 0);
  const entries = state.cardEntries
    .filter((e) => e.month === month && idSet.has(e.cardId))
    .sort((a, b) => (cardOrder.get(a.cardId) ?? 999) - (cardOrder.get(b.cardId) ?? 999) || b.amount - a.amount);
  const used = entries.filter(countsAsUsed).reduce((s, e) => s + e.amount, 0);
  const initialForecast = entries.filter((e) => e.status === "previsto").reduce((s, e) => s + e.amount, 0);
  /**
   * Itens já usados consomem o previsto da mesma categoria: não somam ao total.
   * O "valor atual da fatura" (lançado direto no cartão) continua somando.
   */
  const buckets = new Map<string, { prev: number; used: number; manual: boolean }>();
  for (const e of entries) {
    const manual = e.description === MANUAL_USED_LABEL;
    const key = manual
      ? `manual:${e.cardId}`
      : `cat:${e.cardId}:${e.categoryId ?? "none"}`;
    const b = buckets.get(key) ?? { prev: 0, used: 0, manual };
    if (e.status === "usado") b.used += e.amount;
    else b.prev += e.amount;
    buckets.set(key, b);
  }
  /** Restante previsto: o que ainda falta gastar em cada categoria. */
  const forecast = [...buckets.values()].reduce(
    (s, b) => s + (b.manual ? b.prev : Math.max(0, b.prev - b.used)),
    0,
  );
  /** Ainda cabe = fatura prevista − já usado (campo manual) − restante previsto. */
  const simulated = used + forecast;
  const base = planned > 0 ? planned : simulated;
  return {
    card: cardId === "all" ? null : (cards.find((c) => c.id === cardId) ?? null),
    planned,
    used,
    forecast,
    simulated,
    remaining: planned - simulated,
    attainmentPct: initialForecast > 0 ? (used / initialForecast) * 100 : (used > 0 ? 100 : 0),
    usedPct: base > 0 ? (used / base) * 100 : 0,
    simulatedPct: base > 0 ? (simulated / base) * 100 : 0,
    entries,
  };
}

/** Avança uma chave "YYYY-MM" em n meses. */
export function addMonthsKey(key: string, n: number): string {
  const year = Number(key.slice(0, 4));
  const month = Number(key.slice(5, 7)) - 1 + n;
  return monthKey(year + Math.floor(month / 12), ((month % 12) + 12) % 12);
}

/** Itens "da mesma série": mesmo grupo (parcelas/recorrência) ou mesmo nome no mesmo cartão. */
const normDesc = (s: string) => s.trim().toLowerCase();

export function cardEntrySeries(
  base: CardEntry,
  entries: CardEntry[],
  scope: "one" | "future" | "all",
): CardEntry[] {
  if (scope === "one") return [base];
  return entries.filter((e) => {
    if (e.id === base.id) return true;
    const related =
      (!!base.groupId && e.groupId === base.groupId) ||
      (e.cardId === base.cardId && normDesc(e.description) === normDesc(base.description));
    if (!related) return false;
    return scope === "all" || e.month >= base.month;
  });
}

export function cardEntrySeriesCount(base: CardEntry, entries: CardEntry[]): number {
  return cardEntrySeries(base, entries, "all").length;
}
