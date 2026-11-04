import * as XLSX from "xlsx";

import type { FinanceState } from "./types";

/**
 * Export/import de todos os dados em um único arquivo Excel.
 * O template do export é exatamente o esperado no import: mesmas abas,
 * mesmas colunas e IDs preservados (linha nova sem ID = registro novo).
 */

const SHEETS = {
  accounts: "Contas",
  categories: "Categorias",
  transactions: "Lancamentos",
  cardEntries: "Faturas",
  scenarios: "Cenarios",
} as const;

const bool = (v: unknown) => (v === true || v === "SIM" || v === "sim" || v === 1 || v === "TRUE");
const str = (v: unknown) => (v == null ? "" : String(v).trim());
const num = (v: unknown) => {
  if (typeof v === "number") return v;
  const raw = str(v).replace(/[R$\s.]/g, "").replace(",", ".");
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
};
const iso = (v: unknown) => {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = str(v);
  const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  return s.slice(0, 10);
};

export function buildWorkbook(state: FinanceState): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();

  const accounts = state.accounts.map((a) => ({
    ID: a.id,
    Nome: a.name,
    "Saldo inicial": a.initialBalance,
    Cor: a.color,
    Tipo: a.kind ?? "conta",
    "Atualizado em": a.balanceUpdatedAt ?? "",
  }));

  const categories = state.categories.map((c) => ({
    ID: c.id,
    Nome: c.name,
    Tipo: c.kind,
    Cor: c.color,
    "É cartão": c.isCard ? "SIM" : "",
    Vencimento: c.dueDay ?? "",
    Ordem: c.order ?? "",
  }));

  const accName = new Map(state.accounts.map((a) => [a.id, a.name]));
  const catName = new Map(state.categories.map((c) => [c.id, c.name]));

  const transactions = state.transactions.map((t) => ({
    ID: t.id,
    Tipo: t.type,
    Descrição: t.description,
    Valor: t.amount,
    Data: t.date,
    "Categoria ID": t.categoryId ?? "",
    Categoria: t.categoryId ? (catName.get(t.categoryId) ?? "") : "",
    "Conta ID": t.accountId,
    Conta: accName.get(t.accountId) ?? "",
    "Conta destino ID": t.toAccountId ?? "",
    Concluído: t.done ? "SIM" : "",
    "Concluído em": t.doneAt ?? "",
    Série: t.groupId ?? "",
    Cenário: t.scenarioId ?? "",
    Observação: t.notes ?? "",
  }));

  const cardEntries = state.cardEntries.map((e) => ({
    ID: e.id,
    "Cartão ID": e.cardId,
    Cartão: catName.get(e.cardId) ?? "",
    Mês: e.month,
    Descrição: e.description,
    Valor: e.amount,
    Status: e.status,
    "Categoria ID": e.categoryId ?? "",
    Categoria: e.categoryId ? (catName.get(e.categoryId) ?? "") : "",
    Série: e.groupId ?? "",
  }));

  const scenarios = state.scenarios.map((s) => ({
    ID: s.id,
    Nome: s.name,
    Ativo: s.enabled ? "SIM" : "",
    Cor: s.color,
    Descrição: s.description ?? "",
  }));

  const add = (name: string, rows: Record<string, unknown>[], headers: string[]) => {
    const ws = rows.length
      ? XLSX.utils.json_to_sheet(rows, { header: headers })
      : XLSX.utils.aoa_to_sheet([headers]);
    ws["!cols"] = headers.map((h) => ({ wch: Math.max(12, h.length + 4) }));
    XLSX.utils.book_append_sheet(wb, ws, name);
  };

  add(SHEETS.accounts, accounts, ["ID", "Nome", "Saldo inicial", "Cor", "Tipo"]);
  add(SHEETS.categories, categories, ["ID", "Nome", "Tipo", "Cor", "É cartão", "Vencimento", "Ordem"]);
  add(SHEETS.transactions, transactions, [
    "ID", "Tipo", "Descrição", "Valor", "Data", "Categoria ID", "Categoria",
    "Conta ID", "Conta", "Conta destino ID", "Concluído", "Concluído em",
    "Série", "Cenário", "Observação",
  ]);
  add(SHEETS.cardEntries, cardEntries, [
    "ID", "Cartão ID", "Cartão", "Mês", "Descrição", "Valor", "Status",
    "Categoria ID", "Categoria", "Série",
  ]);
  add(SHEETS.scenarios, scenarios, ["ID", "Nome", "Ativo", "Cor", "Descrição"]);

  return wb;
}

export function exportStateToXlsx(state: FinanceState, fileName?: string) {
  const wb = buildWorkbook(state);
  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, fileName ?? `ora-dados-${stamp}.xlsx`);
}

const uid = () => Math.random().toString(36).slice(2, 10);

function rowsOf(wb: XLSX.WorkBook, name: string): Record<string, unknown>[] {
  const ws = wb.Sheets[name];
  if (!ws) return [];
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: "" });
}

export interface ImportResult {
  state: FinanceState;
  counts: { accounts: number; categories: number; transactions: number; cardEntries: number; scenarios: number };
}

/** Lê o arquivo no mesmo template do export e devolve o estado completo. */
export async function parseXlsxToState(file: File, current: FinanceState): Promise<ImportResult> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { cellDates: true });

  const accRows = rowsOf(wb, SHEETS.accounts);
  const catRows = rowsOf(wb, SHEETS.categories);
  const txRows = rowsOf(wb, SHEETS.transactions);
  const cardRows = rowsOf(wb, SHEETS.cardEntries);
  const scnRows = rowsOf(wb, SHEETS.scenarios);

  const accounts = accRows
    .filter((r) => str(r["Nome"]))
    .map((r) => ({
      id: str(r["ID"]) || uid(),
      name: str(r["Nome"]),
      initialBalance: num(r["Saldo inicial"]),
      color: str(r["Cor"]) || "#5b6cff",
      kind: (["conta", "cartao", "investimento", "carteira"].includes(str(r["Tipo"]))
        ? (str(r["Tipo"]) as "conta")
        : "conta"),
      ...(str(r["Atualizado em"]) ? { balanceUpdatedAt: str(r["Atualizado em"]) } : {}),
    }));

  const categories = catRows
    .filter((r) => str(r["Nome"]))
    .map((r) => ({
      id: str(r["ID"]) || uid(),
      name: str(r["Nome"]),
      kind: (["receita", "despesa", "both"].includes(str(r["Tipo"]))
        ? (str(r["Tipo"]) as "despesa")
        : "despesa"),
      color: str(r["Cor"]) || "#94a3b8",
      ...(bool(r["É cartão"]) ? { isCard: true } : {}),
      ...(num(r["Vencimento"]) ? { dueDay: Math.max(1, Math.min(28, Math.round(num(r["Vencimento"])))) } : {}),
      ...(str(r["Ordem"]) ? { order: Math.max(0, Math.round(num(r["Ordem"]))) } : {}),
    }));

  const accById = new Map(accounts.map((a) => [a.id, a]));
  const accByName = new Map(accounts.map((a) => [a.name.toLowerCase(), a]));
  const catById = new Map(categories.map((c) => [c.id, c]));
  const catByName = new Map(categories.map((c) => [c.name.toLowerCase(), c]));
  const fallbackAccount = accounts[0]?.id ?? current.accounts[0]?.id ?? "";

  const resolveAcc = (id: unknown, name: unknown) =>
    accById.get(str(id))?.id ?? accByName.get(str(name).toLowerCase())?.id ?? "";
  const resolveCat = (id: unknown, name: unknown) =>
    catById.get(str(id))?.id ?? catByName.get(str(name).toLowerCase())?.id ?? "";

  const transactions = txRows
    .filter((r) => str(r["Descrição"]) && num(r["Valor"]) > 0)
    .map((r) => {
      const done = bool(r["Concluído"]);
      const date = iso(r["Data"]) || new Date().toISOString().slice(0, 10);
      const catId = resolveCat(r["Categoria ID"], r["Categoria"]);
      const toId = resolveAcc(r["Conta destino ID"], "");
      const type = (["receita", "despesa", "transferencia", "investimento"].includes(str(r["Tipo"]))
        ? (str(r["Tipo"]) as "despesa")
        : "despesa");
      return {
        id: str(r["ID"]) || uid(),
        type,
        description: str(r["Descrição"]),
        amount: num(r["Valor"]),
        date,
        ...(catId ? { categoryId: catId } : {}),
        accountId: resolveAcc(r["Conta ID"], r["Conta"]) || fallbackAccount,
        ...(toId ? { toAccountId: toId } : {}),
        ...(str(r["Observação"]) ? { notes: str(r["Observação"]) } : {}),
        ...(str(r["Série"]) ? { groupId: str(r["Série"]) } : {}),
        ...(str(r["Cenário"]) ? { scenarioId: str(r["Cenário"]) } : {}),
        ...(done ? { done: true, doneAt: iso(r["Concluído em"]) || date } : {}),
      };
    });

  const cardEntries = cardRows
    .filter((r) => str(r["Descrição"]) || num(r["Valor"]) > 0)
    .map((r) => ({
      id: str(r["ID"]) || uid(),
      cardId: resolveCat(r["Cartão ID"], r["Cartão"]),
      month: str(r["Mês"]).slice(0, 7),
      description: str(r["Descrição"]),
      amount: num(r["Valor"]),
      status: (str(r["Status"]) === "usado" ? "usado" : "previsto") as "usado" | "previsto",
      ...(resolveCat(r["Categoria ID"], r["Categoria"]) ? { categoryId: resolveCat(r["Categoria ID"], r["Categoria"]) } : {}),
      ...(str(r["Série"]) ? { groupId: str(r["Série"]) } : {}),
    }))
    .filter((e) => e.cardId && /^\d{4}-\d{2}$/.test(e.month));

  const scenarios = scnRows
    .filter((r) => str(r["Nome"]))
    .map((r) => ({
      id: str(r["ID"]) || uid(),
      name: str(r["Nome"]),
      enabled: bool(r["Ativo"]),
      color: str(r["Cor"]) || "#94a3b8",
      ...(str(r["Descrição"]) ? { description: str(r["Descrição"]) } : {}),
    }));

  if (!accounts.length && !transactions.length && !categories.length) {
    throw new Error("Arquivo sem dados reconhecíveis. Use o modelo do export.");
  }

  const state: FinanceState = {
    accounts: accounts.length ? accounts : current.accounts,
    categories: categories.length ? categories : current.categories,
    transactions,
    cardEntries,
    scenarios: scenarios.length ? scenarios : current.scenarios,
    tasks: current.tasks ?? [],
  };

  return {
    state,
    counts: {
      accounts: state.accounts.length,
      categories: state.categories.length,
      transactions: state.transactions.length,
      cardEntries: state.cardEntries.length,
      scenarios: state.scenarios.length,
    },
  };
}
