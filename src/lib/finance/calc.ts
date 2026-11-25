import type { CardEntry, FinanceState, Transaction } from "./types";
import { effectiveInvoiceTransactions } from "./cards";

const BUSINESS_TIME_ZONE = "America/Sao_Paulo";

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: BUSINESS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function currentDateParts(date = new Date()) {
  const parts = dateFormatter.formatToParts(date);
  const pick = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { year: pick("year"), month: pick("month") - 1, day: pick("day") };
}

/** Aceita mês fora de 0-11 (normaliza o ano). */
export function isoDate(year: number, month: number, day: number) {
  const y = year + Math.floor(month / 12);
  const m = ((month % 12) + 12) % 12;
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Mês (0-11) de uma data ISO, sem criar objetos Date. */
export function monthOfISO(date: string) {
  return Number(date.slice(5, 7)) - 1;
}

export function yearOfISO(date: string) {
  return Number(date.slice(0, 4));
}

// ===== Horizonte de projeção: do mês atual até dezembro de 2027 =====
export const HORIZON_END_YEAR = 2027;
export const HORIZON_END_MONTH = 11;

/** Índice de mês relativo ao ano base — pode passar de 11. */
export const relMonth = (year: number, month: number, baseYear: number) =>
  (year - baseYear) * 12 + month;

/** Converte um índice relativo em { year, month } reais. */
export const splitRelMonth = (baseYear: number, m: number) => ({
  year: baseYear + Math.floor(m / 12),
  month: ((m % 12) + 12) % 12,
});

export const relMonthOfISO = (date: string, baseYear: number) =>
  relMonth(yearOfISO(date), monthOfISO(date), baseYear);

/** Último índice relativo da projeção (dezembro de 2027). */
export function horizonEndRel(baseYear = currentDateParts().year) {
  return relMonth(HORIZON_END_YEAR, HORIZON_END_MONTH, baseYear);
}

/** Rótulo de um índice relativo: "set" no ano base, "set 27" nos próximos. */
export function monthLabelRel(m: number, baseYear = currentDateParts().year, long = false) {
  const { year, month } = splitRelMonth(baseYear, m);
  const name = (long ? monthNamesLong : monthNames)[month] ?? "";
  const suffix = year === baseYear ? "" : ` ${String(year).slice(2)}`;
  return `${name.toLowerCase()}${suffix}`;
}


const brlFull = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const brlRounded = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const safe = (n: number) => (Number.isFinite(n) ? n : 0);

export const brl = (n: number) => brlFull.format(safe(n));
export const brlShort = (n: number) => brlRounded.format(safe(n) === 0 ? 0 : safe(n));

export const monthNames = [
  "Jan", "Fev", "Mar", "Abr", "Mai", "Jun",
  "Jul", "Ago", "Set", "Out", "Nov", "Dez",
];
export const monthNamesLong = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

/** "2026-08" -> "agosto de 2026" */
export function formatMonthYearKey(key: string) {
  const year = Number(key.slice(0, 4));
  const month = Number(key.slice(5, 7)) - 1;
  const name = monthNamesLong[month];
  if (!name || !Number.isFinite(year)) return key;
  return `${name.toLowerCase()} de ${year}`;
}

/** "2026-08" -> "agosto" */
export function formatMonthKey(key: string) {
  const month = Number(key.slice(5, 7)) - 1;
  const name = monthNamesLong[month];
  if (!name) return key;
  return name.toLowerCase();
}

export function activeTransactions(state: FinanceState): Transaction[] {
  const enabled = new Set(state.scenarios.filter((s) => s.enabled).map((s) => s.id));
  return state.transactions.filter((t) => !t.scenarioId || enabled.has(t.scenarioId));
}

/**
 * Lançamentos que ainda contam para a projeção: ativos e não concluídos.
 * Concluídos permanecem no histórico, mas já estão abatidos do saldo.
 */
export function pendingTransactions(state: FinanceState): Transaction[] {
  return activeTransactions(state).filter((t) => !t.done);
}

/** Lançamentos ativos usando o valor simulado da fatura quando maior que o previsto. */
export function effectiveTransactions(state: FinanceState): Transaction[] {
  return effectiveInvoiceTransactions(state, activeTransactions(state));
}

/** Lançamentos pendentes usando o valor simulado da fatura quando maior que o previsto. */
export function effectivePendingTransactions(state: FinanceState): Transaction[] {
  return effectiveInvoiceTransactions(state, pendingTransactions(state));
}

/** Que meses (índices relativos) têm lançamento, para a trilha de meses dos cards. */
export type MonthLaunchKind = "all" | "pending" | "expense";

export function monthsWithLaunches(
  state: FinanceState,
  kind: MonthLaunchKind = "all",
  baseYear = currentDateParts().year,
): Set<number> {
  const months = new Set<number>();
  for (const t of effectiveTransactions(state)) {
    if (kind === "pending" && (t.done || t.type === "transferencia")) continue;
    if (kind === "expense" && t.type !== "despesa") continue;
    months.add(relMonthOfISO(t.date, baseYear));
  }
  return months;
}

/** Primeiro dia do mês atual: tudo a partir daqui é projeção. */
export function currentMonthStartISO() {
  const now = currentDateParts();
  return isoDate(now.year, now.month, 1);
}

export interface MonthSummary {
  year: number;
  month: number; // 0-11
  /** Índice relativo ao ano atual (pode passar de 11 nos anos seguintes). */
  rel: number;
  label: string;
  saldoInicial: number;
  receitas: number;
  despesas: number;
  investimentos: number;
  saldoFinal: number;
  transactions: Transaction[];
  net: number; // receitas - despesas
}

/** Saldo de partida: soma dos saldos informados manualmente. */
export function currentBalance(state: FinanceState): number {
  return state.accounts.reduce((s, a) => s + safe(a.initialBalance), 0);
}

/**
 * Projeção do mês atual até dezembro de 2027. O dia do lançamento é irrelevante:
 * todo lançamento do mês corrente em diante conta como projeção, e meses
 * encerrados simplesmente saem da linha do tempo (o saldo é atualizado à mão).
 */
export function projectMonths(state: FinanceState): MonthSummary[] {
  const now = currentDateParts();
  const baseYear = now.year;
  const startRel = now.month;
  const endRel = horizonEndRel(baseYear);
  const buckets = new Map<number, Transaction[]>();

  for (const t of effectivePendingTransactions(state)) {
    const rel = relMonthOfISO(t.date, baseYear);
    if (rel < startRel || rel > endRel) continue;
    const list = buckets.get(rel);
    if (list) list.push(t);
    else buckets.set(rel, [t]);
  }

  const months: MonthSummary[] = [];
  let runningBalance = currentBalance(state);

  for (let rel = startRel; rel <= endRel; rel++) {
    const monthTxs = (buckets.get(rel) ?? []).sort((a, b) =>
      a.description.localeCompare(b.description));
    let receitas = 0, despesas = 0, investimentos = 0;
    for (const t of monthTxs) {
      const amount = safe(t.amount);
      if (t.type === "receita") receitas += amount;
      else if (t.type === "despesa") despesas += amount;
      else if (t.type === "investimento") investimentos += amount;
    }
    const saldoInicial = runningBalance;
    const saldoFinal = saldoInicial + receitas - despesas - investimentos;
    const { year, month } = splitRelMonth(baseYear, rel);
    months.push({
      year,
      month,
      rel,
      label: year === baseYear ? monthNames[month] : `${monthNames[month]}/${String(year).slice(2)}`,
      saldoInicial,
      receitas,
      despesas,
      investimentos,
      saldoFinal,
      transactions: monthTxs,
      net: receitas - despesas,
    });
    runningBalance = saldoFinal;
  }

  return months;
}


/** Máscara de moeda em tempo real: dígitos -> "1.234,56" */
export const onlyDigits = (s: string) => s.replace(/\D/g, "").slice(0, 12);
export const maskCents = (digits: string) =>
  (Number(digits || "0") / 100).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
export const centsToNumber = (digits: string) => Number(digits || "0") / 100;
export const numberToCents = (n: number) => String(Math.round(Math.abs(safe(n)) * 100));

/**
 * Despesas por categoria. Sem `month`, considera do mês atual em diante;
 * com `month` (índice relativo ao ano atual), apenas aquele mês.
 */
export function categoryBreakdown(state: FinanceState, month?: number | null, includeDone = true) {
  const cutoff = currentMonthStartISO();
  const year = currentDateParts().year;
  const map = new Map<string, number>();
  const source = includeDone ? effectiveTransactions(state) : effectivePendingTransactions(state);
  for (const t of source) {
    if (t.type !== "despesa") continue;
    if (typeof month === "number") {
      if (relMonthOfISO(t.date, year) !== month) continue;
    } else if (t.date < cutoff) continue;
    const key = t.categoryId ?? "cat-outros";
    map.set(key, (map.get(key) ?? 0) + safe(t.amount));
  }
  return [...map.entries()]
    .map(([id, value]) => ({ id, value, category: state.categories.find((c) => c.id === id) }))
    .sort((a, b) => b.value - a.value);
}

/** Movimentações realizadas já estão no saldo informado: o saldo é o valor editável. */
export function accountBalances(state: FinanceState) {
  return state.accounts.map((a) => ({ account: a, balance: safe(a.initialBalance) }));
}

export function upcomingTransactions(state: FinanceState, limit = 5) {
  const monthStart = currentMonthStartISO();
  return effectivePendingTransactions(state)
    .filter((t) => t.date >= monthStart)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, limit);
}

/** A partir do dia 28 a agenda já mostra o mês seguinte. */
export const AGENDA_ROLLOVER_DAY = 28;

/** Mês da agenda ("YYYY-MM"): o corrente, ou o seguinte a partir do dia 28. */
export function agendaMonth() {
  const { year, month, day } = currentDateParts();
  if (day < AGENDA_ROLLOVER_DAY) return { year, month, rolled: false };
  return month === 11
    ? { year: year + 1, month: 0, rolled: true }
    : { year, month: month + 1, rolled: true };
}

/**
 * Lançamentos pendentes da agenda: tudo em aberto até o fim do mês da agenda,
 * incluindo atrasados de meses passados, ordenados por data.
 */
export function agendaTransactions(state: FinanceState, limit = 5) {
  const { year, month } = agendaMonth();
  const to = isoDate(year, month, 31);
  return effectivePendingTransactions(state)
    .filter((t) => t.type !== "transferencia" && t.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, limit);
}

export type AgendaItem =
  | { kind: "transaction"; date: string; value: Transaction }
  | { kind: "card"; date: string; value: CardEntry };

/**
 * Itens da agenda: lançamentos pendentes + lançamentos de fatura de cartão
 * (usados ou previstos) do mês da agenda, ordenados por data.
 */
export function agendaItems(state: FinanceState, limit = 12): AgendaItem[] {
  const { year, month } = agendaMonth();
  const to = isoDate(year, month, 31);
  const agendaKey = isoDate(year, month, 1).slice(0, 7);

  const txs = effectivePendingTransactions(state)
    .filter((t) => t.type !== "transferencia" && t.date <= to)
    .map((t): AgendaItem => ({ kind: "transaction", date: t.date, value: t }));

  const cardIds = new Set(state.categories.filter((c) => c.isCard).map((c) => c.id));
  const entries = state.cardEntries
    .filter((e) => e.month === agendaKey && cardIds.has(e.cardId))
    .map((e): AgendaItem => ({ kind: "card", date: `${e.month}-01`, value: e }));

  return [...txs, ...entries]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, limit);
}

/** Dia (1-31) de uma data ISO. */
export const dayOfISO = (date: string) => Number(date.slice(8, 10)) || 1;

/** Último dia do mês (0-11) no ano informado. */
export function daysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}


/** Data de hoje (ISO) no fuso de negócio. */
export function todayISO() {
  const { year, month, day } = currentDateParts();
  return isoDate(year, month, day);
}

/** Data de amanhã (ISO) no fuso de negócio. */
export function tomorrowISO() {
  const { year, month, day } = currentDateParts();
  const last = daysInMonth(year, month);
  if (day < last) return isoDate(year, month, day + 1);
  return month === 11 ? isoDate(year + 1, 0, 1) : isoDate(year, month + 1, 1);
}

export type DueUrgency = "late" | "today" | "tomorrow" | null;

/** Urgência de um vencimento: atrasado, hoje, amanhã — ou nada. */
export function dueUrgency(date: string, today = todayISO(), tomorrow = tomorrowISO()): DueUrgency {
  if (date < today) return "late";
  if (date === today) return "today";
  if (date === tomorrow) return "tomorrow";
  return null;
}
