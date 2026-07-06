import type { FinanceState, Transaction } from "./types";

const BUSINESS_TIME_ZONE = "America/Sao_Paulo";

export function currentDateParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: BUSINESS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const pick = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { year: pick("year"), month: pick("month") - 1, day: pick("day") };
}

export function isoDate(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseISODate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return { year, month: month - 1, day };
}

export const brl = (n: number) =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

export const brlPrecise = (n: number) =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const monthNames = [
  "Jan", "Fev", "Mar", "Abr", "Mai", "Jun",
  "Jul", "Ago", "Set", "Out", "Nov", "Dez",
];
export const monthNamesLong = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

export function formatShortDate(date: string) {
  const { day, month } = parseISODate(date);
  return `${String(day).padStart(2, "0")} de ${monthNames[month].toLowerCase()}.`;
}

export function formatMonthYearKey(key: string) {
  const [year, month] = key.split("-").map(Number);
  return `${monthNamesLong[month - 1].toLowerCase()} de ${year}`;
}

export function activeTransactions(state: FinanceState): Transaction[] {
  const enabled = new Set(state.scenarios.filter((s) => s.enabled).map((s) => s.id));
  return state.transactions.filter((t) => !t.scenarioId || enabled.has(t.scenarioId));
}

export function todayISO() {
  const today = currentDateParts();
  return isoDate(today.year, today.month, today.day);
}

export interface MonthSummary {
  year: number;
  month: number; // 0-11
  label: string;
  saldoInicial: number;
  receitas: number;
  despesas: number;
  investimentos: number;
  transferencias: number;
  saldoFinal: number;
  patrimonio: number;
  transactions: Transaction[];
  net: number; // receitas - despesas
}

export function initialCash(state: FinanceState): number {
  // sum of "cash" accounts initial balances (exclude type investimento? we'll include everything as liquid)
  return state.accounts.reduce((s, a) => s + a.initialBalance, 0);
}

export function initialInvested(state: FinanceState): number {
  return state.accounts
    .filter((a) => a.kind === "investimento")
    .reduce((s, a) => s + a.initialBalance, 0);
}

export function currentBalance(state: FinanceState): number {
  const today = todayISO();
  const now = currentDateParts();
  const startOfMonth = isoDate(now.year, now.month, 1);
  const txs = activeTransactions(state).filter((t) => t.date >= startOfMonth && t.date <= today);
  let bal = initialCash(state);
  for (const t of txs) {
    if (t.type === "receita") bal += t.amount;
    else if (t.type === "despesa") bal -= t.amount;
    else if (t.type === "investimento") bal -= t.amount;
  }
  return bal;
}

export function currentPatrimonio(state: FinanceState): number {
  const today = todayISO();
  const now = currentDateParts();
  const startOfMonth = isoDate(now.year, now.month, 1);
  const txs = activeTransactions(state).filter((t) => t.date >= startOfMonth && t.date <= today);
  let p = initialCash(state);
  for (const t of txs) {
    if (t.type === "receita") p += t.amount;
    else if (t.type === "despesa") p -= t.amount;
  }
  return p;
}

export function projectMonths(state: FinanceState, opts?: { fromToday?: boolean }): MonthSummary[] {
  const now = currentDateParts();
  const year = now.year;
  const startMonth = now.month;
  const endMonth = 11;
  const today = todayISO();
  const all = activeTransactions(state);
  // Realized (past) transactions are already reflected in the opening balance
  const realized = all.filter((t) => t.date < today);
  const txs = all.filter((t) => {
    if (t.date < today) return false;
    const d = parseISODate(t.date);
    return d.year === year && d.month >= startMonth;
  });
  let initial = initialCash(state);
  for (const t of realized) {
    if (t.type === "receita") initial += t.amount;
    else if (t.type === "despesa") initial -= t.amount;
    else if (t.type === "investimento") initial -= t.amount;
  }
  const months: MonthSummary[] = [];
  let runningBalance = initial;
  let runningPatrimonio = initial;
  for (let m = startMonth; m <= endMonth; m++) {
    const monthTxs = txs.filter((t) => parseISODate(t.date).month === m);
    let receitas = 0, despesas = 0, investimentos = 0, transferencias = 0;
    for (const t of monthTxs) {
      if (t.type === "receita") receitas += t.amount;
      else if (t.type === "despesa") despesas += t.amount;
      else if (t.type === "investimento") investimentos += t.amount;
      else if (t.type === "transferencia") transferencias += t.amount;
    }
    const saldoInicial = runningBalance;
    const saldoFinal = saldoInicial + receitas - despesas - investimentos;
    runningPatrimonio += receitas - despesas;
    months.push({
      year, month: m, label: monthNames[m],
      saldoInicial, receitas, despesas, investimentos, transferencias,
      saldoFinal, patrimonio: runningPatrimonio,
      transactions: monthTxs.sort((a, b) => a.date.localeCompare(b.date)),
      net: receitas - despesas,
    });
    runningBalance = saldoFinal;
  }
  if (opts?.fromToday) {
    return months;
  }
  return months;
}

export function categoryBreakdown(state: FinanceState, months?: number) {
  const txs = activeTransactions(state);
  const now = currentDateParts();
  let cutoffYear = now.year;
  let cutoffMonth = months ? now.month - months : 0;
  while (cutoffMonth < 0) {
    cutoffMonth += 12;
    cutoffYear -= 1;
  }
  const cutoff = isoDate(cutoffYear, cutoffMonth, 1);
  const map = new Map<string, number>();
  for (const t of txs) {
    if (t.type !== "despesa") continue;
    if (t.date < cutoff) continue;
    map.set(t.categoryId ?? "cat-outros", (map.get(t.categoryId ?? "cat-outros") ?? 0) + t.amount);
  }
  return [...map.entries()]
    .map(([id, value]) => ({
      id,
      value,
      category: state.categories.find((c) => c.id === id),
    }))
    .sort((a, b) => b.value - a.value);
}

export function accountBalances(state: FinanceState) {
  const today = todayISO();
  const now = currentDateParts();
  const startOfMonth = isoDate(now.year, now.month, 1);
  const txs = activeTransactions(state).filter((t) => t.date >= startOfMonth && t.date <= today);
  return state.accounts.map((a) => {
    let bal = a.initialBalance;
    for (const t of txs) {
      if (t.type === "receita" && t.accountId === a.id) bal += t.amount;
      else if (t.type === "despesa" && t.accountId === a.id) bal -= t.amount;
      else if (t.type === "investimento") {
        if (t.accountId === a.id) bal -= t.amount;
        if (t.toAccountId === a.id) bal += t.amount;
      } else if (t.type === "transferencia") {
        if (t.accountId === a.id) bal -= t.amount;
        if (t.toAccountId === a.id) bal += t.amount;
      }
    }
    return { account: a, balance: bal };
  });
}

export function upcomingTransactions(state: FinanceState, limit = 5) {
  const today = todayISO();
  return activeTransactions(state)
    .filter((t) => t.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, limit);
}

export function insights(state: FinanceState) {
  const months = projectMonths(state);
  const cat = categoryBreakdown(state);
  const totalReceitas = months.reduce((s, m) => s + m.receitas, 0);
  const totalDespesas = months.reduce((s, m) => s + m.despesas, 0);
  const avgReceitas = totalReceitas / months.length;
  const avgDespesas = totalDespesas / months.length;
  const saving = totalReceitas > 0 ? (totalReceitas - totalDespesas) / totalReceitas : 0;
  const worst = [...months].sort((a, b) => a.saldoFinal - b.saldoFinal)[0];
  const best = [...months].sort((a, b) => b.net - a.net)[0];
  const december = months[months.length - 1];
  return {
    totalReceitas, totalDespesas, avgReceitas, avgDespesas,
    savingRate: saving,
    worstMonth: worst,
    bestMonth: best,
    december,
    topCategory: cat[0],
    minBalance: worst?.saldoFinal ?? 0,
  };
}

export function alerts(state: FinanceState) {
  const months = projectMonths(state);
  const list: { severity: "warn" | "info" | "danger"; title: string; detail?: string }[] = [];
  for (const m of months) {
    if (m.saldoFinal < 0)
      list.push({ severity: "danger", title: `${monthNamesLong[m.month]}: saldo negativo`, detail: brl(m.saldoFinal) });
  }
  const ins = insights(state);
  if (ins.savingRate < 0.1 && ins.totalReceitas > 0)
    list.push({ severity: "warn", title: "Taxa de poupança baixa", detail: `${(ins.savingRate * 100).toFixed(0)}% da renda` });
  if (ins.topCategory && ins.topCategory.value > ins.totalReceitas * 0.4)
    list.push({ severity: "warn", title: `Gasto alto em ${ins.topCategory.category?.name}`, detail: brl(ins.topCategory.value) });
  return list;
}