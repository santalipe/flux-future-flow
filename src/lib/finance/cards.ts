import type { CardEntry, Category, FinanceState, Transaction } from "./types";
import { currentDateParts, daysInMonth, horizonEndRel, isoDate, splitRelMonth } from "./calc";

/** Descrição reservada do valor de fatura lançado direto no cartão. */
export const MANUAL_USED_LABEL = "Valor atual da fatura";

/** Prefixo de fatura virtual criada quando há simulado > 0 sem lançamento previsto no mês. */
export const VIRTUAL_INVOICE_PREFIX = "sim-invoice:";

export const isVirtualInvoice = (t: Pick<Transaction, "id">): boolean =>
  t.id.startsWith(VIRTUAL_INVOICE_PREFIX);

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
  /** Valor efetivo da fatura: soma por cartão de max(previsto, simulado). */
  effective: number;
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
  const primaryCardId = cards[0]?.id;
  const allCardIds = new Set(cards.map((c) => c.id));
  const ids = cardId === "all" ? cards.map((c) => c.id) : [cardId];
  const idSet = new Set(ids);
  const cardOrder = new Map(cards.map((c, i) => [c.id, i]));
  const perCard = new Map<string, { planned: number; used: number; forecast: number }>();
  let planned = 0;
  for (const id of ids) {
    const p = plannedInvoice(state, id, month);
    planned += p;
    perCard.set(id, { planned: p, used: 0, forecast: 0 });
  }
  const allMonthEntries = state.cardEntries.filter((e) => e.month === month && allCardIds.has(e.cardId));
  const entries = allMonthEntries
    .filter((e) => idSet.has(e.cardId))
    .sort((a, b) => (cardOrder.get(a.cardId) ?? 999) - (cardOrder.get(b.cardId) ?? 999) || b.amount - a.amount);
  let used = 0;
  for (const e of entries) {
    if (!countsAsUsed(e)) continue;
    used += e.amount;
    const c = perCard.get(e.cardId);
    if (c) c.used += e.amount;
  }
  const includesPrimary = !!primaryCardId && idSet.has(primaryCardId);
  const initialForecast = includesPrimary
    ? allMonthEntries.filter((e) => e.status === "previsto").reduce((s, e) => s + e.amount, 0)
    : 0;
  /**
   * Orçamentos ("previsto") são compartilhados por categoria entre todos os cartões:
   * gastos de qualquer cartão consomem o orçamento da categoria e o restante é projetado
   * exclusivamente no cartão principal (primeiro da lista).
   */
  const buckets = new Map<string, { prev: number; used: number; manual: boolean }>();
  for (const e of allMonthEntries) {
    const manual = e.description === MANUAL_USED_LABEL;
    const key = manual ? "manual" : `cat:${e.categoryId ?? "none"}`;
    const b = buckets.get(key) ?? { prev: 0, used: 0, manual };
    if (e.status === "usado") b.used += e.amount;
    else b.prev += e.amount;
    buckets.set(key, b);
  }
  /** Restante planejado do mês inteiro, projetado no cartão principal. */
  let sharedForecast = 0;
  for (const b of buckets.values()) {
    sharedForecast += b.manual ? b.prev : Math.max(0, b.prev - b.used);
  }
  let forecast = 0;
  if (primaryCardId && perCard.has(primaryCardId)) {
    perCard.get(primaryCardId)!.forecast = sharedForecast;
    forecast = sharedForecast;
  }
  /** Ainda cabe = fatura prevista − já usado (campo manual) − restante previsto. */
  const simulated = used + forecast;
  let effective = 0;
  for (const c of perCard.values()) {
    effective += Math.max(c.planned, c.used + c.forecast);
  }
  const base = planned > 0 ? planned : simulated;
  return {
    card: cardId === "all" ? null : (cards.find((c) => c.id === cardId) ?? null),
    planned,
    used,
    forecast,
    simulated,
    effective,
    remaining: planned - simulated,
    attainmentPct: initialForecast > 0 ? (used / initialForecast) * 100 : (used > 0 ? 100 : 0),
    usedPct: base > 0 ? (used / base) * 100 : 0,
    simulatedPct: base > 0 ? (simulated / base) * 100 : 0,
    entries,
  };
}

/**
 * Ajusta faturas pendentes quando o valor simulado (usado + planejado) passa do previsto,
 * sem alterar os lançamentos armazenados. Faturas já concluídas não são infladas;
 * meses atuais/futuros sem fatura lançada mas com simulado > 0 entram como fatura virtual.
 */
export function effectiveInvoiceTransactions(
  state: FinanceState,
  txs: Transaction[],
): Transaction[] {
  if (state.cardEntries.length === 0) return txs;
  const cards = cardCategories(state);
  if (cards.length === 0) return txs;
  const primaryCardId = cards[0]?.id;
  const cardMap = new Map(cards.map((c) => [c.id, c]));

  const pairs = new Map<string, { cardId: string; month: string }>();
  for (const e of state.cardEntries) {
    if (!cardMap.has(e.cardId)) continue;
    const k = `${e.cardId}|${e.month}`;
    if (!pairs.has(k)) pairs.set(k, { cardId: e.cardId, month: e.month });
    // Orçamentos projetam o restante no cartão principal mesmo se salvos antes em outro cartão.
    if (e.status === "previsto" && primaryCardId) {
      const pk = `${primaryCardId}|${e.month}`;
      if (!pairs.has(pk)) pairs.set(pk, { cardId: primaryCardId, month: e.month });
    }
  }
  if (pairs.size === 0) return txs;

  const txIds = new Set(txs.map((t) => t.id));
  const minVirtualMonth = currentMonthKey();
  const fallbackAccountId =
    state.accounts.find((a) => a.kind === "conta")?.id ?? state.accounts[0]?.id ?? "";
  const boosts = new Map<string, number>();
  const virtuals: Transaction[] = [];

  for (const { cardId, month } of pairs.values()) {
    const s = cardSummary(state, month, cardId);
    const extra = s.simulated - s.planned;
    if (extra <= 0) continue;

    const official = state.transactions.filter(
      (t) =>
        t.type === "despesa" &&
        !t.scenarioId &&
        t.categoryId === cardId &&
        t.date.slice(0, 7) === month,
    );

    if (official.length > 0) {
      const target = official
        .filter((t) => !t.done && txIds.has(t.id))
        .sort((a, b) => b.amount - a.amount)[0];
      if (target) boosts.set(target.id, (boosts.get(target.id) ?? 0) + extra);
    } else if (month >= minVirtualMonth) {
      const card = cardMap.get(cardId);
      if (!card) continue;
      const y = Number(month.slice(0, 4));
      const mi = Number(month.slice(5, 7)) - 1;
      const day = Math.min(card.dueDay ?? 10, daysInMonth(y, mi));
      const short = card.name.replace("Cartão ", "").trim();
      const accountId =
        state.accounts.find((a) => a.name.toLowerCase() === short.toLowerCase())?.id ??
        fallbackAccountId;
      virtuals.push({
        id: `${VIRTUAL_INVOICE_PREFIX}${card.id}:${month}`,
        type: "despesa",
        description: `Fatura ${short}`.trim(),
        amount: s.simulated,
        date: isoDate(y, mi, day),
        categoryId: card.id,
        accountId,
      });
    }
  }

  if (boosts.size === 0 && virtuals.length === 0) return txs;
  const adjusted = boosts.size > 0
    ? txs.map((t) => {
        const add = boosts.get(t.id);
        return add ? { ...t, amount: t.amount + add } : t;
      })
    : txs;
  return virtuals.length > 0 ? [...adjusted, ...virtuals] : adjusted;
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
