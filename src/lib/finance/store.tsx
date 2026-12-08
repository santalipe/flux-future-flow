import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type {
  Account,
  CardEntry,
  Category,
  FinanceState,
  Scenario,
  Transaction,
  Task,
} from "./types";
import { patchAccount, withBalanceStamp } from "./account";
import { currentDateParts, daysInMonth, horizonEndRel, isoDate } from "./calc";
import { cardEntrySeries, MANUAL_USED_LABEL } from "./cards";
import { renameTaskById, reorderTasksByIds } from "./tasks";
import { reconcileTransfers } from "./transfers";
import { readCsvHistory, recoverCsvDates } from "./csv-history";
import { defaultTransactionDone } from "./transaction-status";
import { cashCompletionStamp } from "./cash-history";
import {
  fetchWorkspaceState,
  resolveWorkspaceId,
  saveWorkspaceState,
  workspaceUrl,
} from "./cloud";

const STORAGE_KEY = "finapp.state.v2";
const SAVE_DEBOUNCE_MS = 700;

const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const defaultAccounts: Account[] = [
  { id: "acc-nubank", name: "Nubank", initialBalance: 4200, color: "#8a05be", kind: "conta" },
  { id: "acc-itau", name: "Itaú", initialBalance: 8600, color: "#ec7000", kind: "conta" },
  { id: "acc-invest", name: "Investimentos", initialBalance: 32000, color: "#5b6cff", kind: "investimento" },
  { id: "acc-carteira", name: "Carteira", initialBalance: 250, color: "#8a8f98", kind: "carteira" },
];

const defaultCategories: Category[] = [
  { id: "cat-salario", name: "Salário", kind: "receita", color: "#22c55e" },
  { id: "cat-freela", name: "Freelance", kind: "receita", color: "#16a34a" },
  { id: "cat-dividendos", name: "Dividendos", kind: "receita", color: "#0ea5e9" },
  { id: "cat-cartao-nubank", name: "Cartão Nubank", kind: "despesa", color: "#8a05be", isCard: true },
  { id: "cat-cartao-itau", name: "Cartão Itaú", kind: "despesa", color: "#ec7000", isCard: true },
  { id: "cat-cartao-inter", name: "Cartão Inter", kind: "despesa", color: "#ff7a00", isCard: true },
  { id: "cat-avista", name: "À vista", kind: "despesa", color: "#ef4444" },
  { id: "cat-invest", name: "Investimentos", kind: "despesa", color: "#5b6cff" },
  { id: "cat-outros", name: "Outros", kind: "both", color: "#94a3b8" },
];

const defaultScenarios: Scenario[] = [
  {
    id: "sc-carro", name: "Comprar carro em setembro", enabled: false, color: "#5b6cff",
    description: "Entrada + parcelas de financiamento",
  },
  {
    id: "sc-bonus", name: "Bônus em novembro", enabled: false, color: "#22c55e",
    description: "Recebimento único",
  },
];

const seedPlan: Array<Omit<Transaction, "id" | "date" | "groupId">> = [
  { type: "receita", description: "Salário", amount: 9500, categoryId: "cat-salario", accountId: "acc-itau" },
  { type: "despesa", description: "Fatura Nubank", amount: 1800, categoryId: "cat-cartao-nubank", accountId: "acc-nubank" },
  { type: "despesa", description: "Fatura Itaú", amount: 1200, categoryId: "cat-cartao-itau", accountId: "acc-itau" },
  { type: "despesa", description: "Fatura Inter", amount: 900, categoryId: "cat-cartao-inter", accountId: "acc-itau" },
  { type: "despesa", description: "Gastos à vista", amount: 1600, categoryId: "cat-avista", accountId: "acc-nubank" },
  { type: "investimento", description: "Aporte mensal", amount: 1500, categoryId: "cat-invest", accountId: "acc-itau", toAccountId: "acc-invest" },
];

function seedTransactions(): Transaction[] {
  const { year, month } = currentDateParts();
  const groups = seedPlan.map(() => uid());
  const txs: Transaction[] = [];
  for (let m = month; m <= horizonEndRel(year); m++) {
    seedPlan.forEach((tpl, i) => {
      txs.push({ ...tpl, id: uid(), groupId: groups[i], date: isoDate(year, m, 1) });
    });
  }
  return txs;
}

// Construído sob demanda: a semeadura usa crypto.randomUUID()/Math.random(),
// proibidos no escopo de módulo no runtime de borda. Nunca vire uma constante.
let cachedDefaultState: FinanceState | undefined;

function getDefaultState(): FinanceState {
  if (!cachedDefaultState) {
    cachedDefaultState = {
      accounts: defaultAccounts,
      categories: defaultCategories,
      transactions: seedTransactions(),
      scenarios: defaultScenarios,
      cardEntries: [],
      tasks: [],
    };
  }
  return cachedDefaultState;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isAccount(value: unknown): value is Account {
  return isRecord(value)
    && typeof value.id === "string"
    && typeof value.name === "string"
    && typeof value.initialBalance === "number"
    && Number.isFinite(value.initialBalance)
    && typeof value.color === "string";
}

function isCategory(value: unknown): value is Category {
  return isRecord(value)
    && typeof value.id === "string"
    && typeof value.name === "string"
    && (value.kind === "receita" || value.kind === "despesa" || value.kind === "both")
    && typeof value.color === "string";
}

function isScenario(value: unknown): value is Scenario {
  return isRecord(value)
    && typeof value.id === "string"
    && typeof value.name === "string"
    && typeof value.enabled === "boolean"
    && typeof value.color === "string";
}

function isCardEntry(value: unknown): value is CardEntry {
  return isRecord(value)
    && typeof value.id === "string"
    && typeof value.cardId === "string"
    && typeof value.month === "string"
    && /^\d{4}-\d{2}$/.test(value.month)
    && typeof value.description === "string"
    && typeof value.amount === "number"
    && Number.isFinite(value.amount)
    && (value.status === "usado" || value.status === "previsto");
}

function isTask(value: unknown): value is Task {
  return isRecord(value)
    && typeof value.id === "string"
    && typeof value.text === "string"
    && typeof value.done === "boolean";
}

function isTransaction(value: unknown): value is Transaction {
  return isRecord(value)
    && typeof value.id === "string"
    && (value.type === "receita"
      || value.type === "despesa"
      || value.type === "transferencia"
      || value.type === "investimento")
    && typeof value.description === "string"
    && typeof value.amount === "number"
    && Number.isFinite(value.amount)
    && value.amount >= 0
    && typeof value.date === "string"
    && /^\d{4}-\d{2}-\d{2}$/.test(value.date)
    && typeof value.accountId === "string";
}

function normalizeState(value: unknown): FinanceState {
  const fallback = getDefaultState();
  if (!isRecord(value)) return fallback;
  const pick = <T,>(raw: unknown, guard: (v: unknown) => v is T, def: T[]): T[] =>
    Array.isArray(raw) ? raw.filter(guard) : def;
  return {
    accounts: pick(value.accounts, isAccount, fallback.accounts),
    categories: pick(value.categories, isCategory, fallback.categories),
    scenarios: pick(value.scenarios, isScenario, fallback.scenarios),
    transactions: pick(value.transactions, isTransaction, fallback.transactions),
    cardEntries: Array.isArray(value.cardEntries) ? value.cardEntries.filter(isCardEntry) : [],
    tasks: Array.isArray(value.tasks) ? value.tasks.filter(isTask) : [],
  };
}

function loadLocal(): FinanceState {
  if (typeof window === "undefined") return getDefaultState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? normalizeState(JSON.parse(raw)) : getDefaultState();
  } catch {
    return getDefaultState();
  }
}

function saveLocal(state: FinanceState) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Armazenamento indisponível (navegação privada, cota cheia).
    // Falha de persistência local nunca deve derrubar a interface.
  }
}

/** Um lançamento nunca passa de dezembro de 2027. */
const clampMonth = (month: number) => Math.min(11, Math.max(0, month));

export type SyncStatus = "loading" | "saving" | "synced" | "error";

export interface NewTransactionInput extends Omit<Transaction, "id"> {
  recurrence?: "none" | "monthly";
  recurrenceMonths?: number;
  installments?: number;
}

interface FinanceActions {
  addTransaction: (t: NewTransactionInput) => void;
  updateTransaction: (id: string, patch: Partial<Transaction>) => void;
  updateTransactionScope: (
    id: string,
    patch: Partial<Transaction>,
    scope: "one" | "future" | "all",
  ) => void;
  makeTransactionRecurring: (id: string, months?: number) => void;
  toggleTransactionDone: (id: string) => void;
  updateTransactionsByCategory: (categoryId: string, patch: Partial<Transaction>) => void;
  removeTransaction: (id: string) => void;
  removeTransactionScope: (id: string, scope: "one" | "future" | "all") => void;
  removeTransactions: (ids: string[]) => void;
  restoreTransactions: (items: Transaction[]) => void;
  addAccount: (a: Omit<Account, "id">) => void;
  updateAccount: (id: string, patch: Partial<Account>) => void;
  removeAccount: (id: string) => void;
  addCategory: (c: Omit<Category, "id">) => string;
  updateCategory: (id: string, patch: Partial<Category>) => void;

  removeCategory: (id: string) => void;
  addScenario: (s: Omit<Scenario, "id" | "enabled">) => void;
  toggleScenario: (id: string) => void;
  removeScenario: (id: string) => void;
  addCardEntry: (e: Omit<CardEntry, "id">) => string | undefined;
  updateCardEntry: (id: string, patch: Partial<CardEntry>) => void;
  updateCardEntryScope: (
    id: string,
    patch: Partial<CardEntry>,
    scope: "one" | "future" | "all",
  ) => void;
  removeCardEntry: (id: string) => void;
  removeCardEntryScope: (id: string, scope: "one" | "future" | "all") => void;
  removeCardEntries: (ids: string[]) => void;
  restoreCardEntries: (items: CardEntry[]) => void;
  addTask: (text: string) => void;
  toggleTask: (id: string) => void;
  updateTask: (id: string, text: string) => void;
  removeTask: (id: string) => void;
  reorderTasks: (orderedIds: string[]) => void;
  replaceState: (next: FinanceState) => void;
  reset: () => void;

}

interface FinanceContextValue extends FinanceState, FinanceActions {
  workspaceId: string;
  shareUrl: string;
  syncStatus: SyncStatus;
  refreshFromCloud: () => void;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

export function FinanceProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<FinanceState>(getDefaultState);
  const [hydrated, setHydrated] = useState(false);
  const [workspaceId, setWorkspaceId] = useState("");
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("loading");
  // Enquanto houver alteração local pendente, não sobrescrevemos com a nuvem.
  const dirtyRef = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  const applyRemote = useCallback((remote: unknown) => {
    const next = normalizeState(remote);
    setState(next);
    saveLocal(next);
    dirtyRef.current = false;
  }, []);

  // Carrega: nuvem primeiro, caindo para o cache local.
  useEffect(() => {
    let cancelled = false;
    const id = resolveWorkspaceId();
    setWorkspaceId(id);
    const local = loadLocal();

    (async () => {
      try {
        const remote = await fetchWorkspaceState(id);
        if (cancelled) return;
        if (remote?.state && Object.keys(remote.state as object).length > 0) {
          applyRemote(remote.state);
        } else {
          // Primeiro acesso deste link: publica o que existe localmente.
          applyRemote(local);
          await saveWorkspaceState(id, local);
        }
        if (!cancelled) setSyncStatus("synced");
      } catch {
        if (cancelled) return;
        applyRemote(local);
        setSyncStatus("error");
      } finally {
        if (!cancelled) setHydrated(true);
      }
    })();

    return () => { cancelled = true; };
  }, [applyRemote]);

  // Persiste local + nuvem com debounce a cada alteração.
  useEffect(() => {
    if (!hydrated || !workspaceId || !dirtyRef.current) return;
    setSyncStatus("saving");
    const snapshot = state;
    const timer = window.setTimeout(() => {
      saveLocal(snapshot);
      saveWorkspaceState(workspaceId, snapshot)
        .then(() => {
          if (stateRef.current === snapshot) {
            dirtyRef.current = false;
            setSyncStatus("synced");
          }
        })
        .catch(() => setSyncStatus("error"));
    }, SAVE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [state, hydrated, workspaceId]);

  // Garante o cache local mesmo se a aba fechar antes do debounce.
  useEffect(() => {
    if (!hydrated) return;
    const flush = () => { if (dirtyRef.current) saveLocal(stateRef.current); };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [hydrated]);

  const refreshFromCloud = useCallback(() => {
    if (!workspaceId || dirtyRef.current) return;
    setSyncStatus("loading");
    fetchWorkspaceState(workspaceId)
      .then((remote) => {
        if (dirtyRef.current) return;
        if (remote?.state && Object.keys(remote.state as object).length > 0) {
          applyRemote(remote.state);
        }
        setSyncStatus("synced");
      })
      .catch(() => setSyncStatus("error"));
  }, [workspaceId, applyRemote]);

  // Ao voltar para a aba, busca a versão mais recente (outro aparelho pode ter editado).
  useEffect(() => {
    if (!hydrated || !workspaceId) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") refreshFromCloud();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [hydrated, workspaceId, refreshFromCloud]);

  // Recover all invoice months after cloud hydration, in one metadata-only update.
  useEffect(() => {
    if (!hydrated) return;
    const firstCard = state.categories.filter((c) => c.isCard).sort((a, b) => (a.order ?? 999) - (b.order ?? 999))[0];
    if (!firstCard) return;
    const history = readCsvHistory();
    const recovered = recoverCsvDates(state.cardEntries, history, firstCard.id);
    if (recovered === state.cardEntries) return;
    dirtyRef.current = true;
    setState((current) => ({ ...current, cardEntries: recoverCsvDates(current.cardEntries, history, firstCard.id) }));
  }, [hydrated, state.cardEntries, state.categories]);

  // Ações estáveis: só usam atualizações funcionais, nunca o estado atual.
  const actions = useMemo<FinanceActions>(() => {
    const mutate = (fn: (s: FinanceState) => FinanceState) => {
      dirtyRef.current = true;
      setState((s) => reconcileTransfers(s, fn(s), new Date().toISOString()));
    };
    return {
      addTransaction: ({ recurrence, recurrenceMonths, installments, ...t }) => {
        const amount = Number(t.amount);
        if (!Number.isFinite(amount) || amount <= 0) return;
        const year = Number(t.date.slice(0, 4));
        const month = clampMonth(Number(t.date.slice(5, 7)) - 1);
        const day = Number(t.date.slice(8, 10)) || 1;
        const at = (m: number) => isoDate(year, m, Math.min(day, daysInMonth(year, m)));
        const group = t.groupId || uid();
        const list: Transaction[] = [];

        if (recurrence === "monthly") {
          const room = horizonEndRel(year) - month + 1;
          const count = Math.min(recurrenceMonths ?? room, room);
          for (let i = 0; i < Math.max(1, count); i++) {
            list.push({ ...t, amount, id: uid(), groupId: group, date: at(month + i) });
          }
        } else if (installments && installments > 1) {
          const count = Math.min(installments, horizonEndRel(year) - month + 1);
          const per = Math.round((amount / installments) * 100) / 100;
          for (let i = 0; i < count; i++) {
            list.push({
              ...t,
              id: uid(),
              groupId: group,
              amount: per,
              description: `${t.description} (${i + 1}/${installments})`,
              date: at(month + i),
            });

          }
        } else {
          list.push({ ...t, amount, id: uid(), date: at(month) });
        }
        // A chave escolhida vale para a ocorrência editada; as demais seguem sua própria data.
        // Assim, uma recorrência iniciada hoje não marca meses futuros como efetuados.
        const createdAt = new Date().toISOString();
        const items = list.map((item, index) => {
          const hasDateDefault = item.type === "despesa" || item.type === "receita";
          const done = index === 0 && t.done !== undefined
            ? t.done
            : hasDateDefault ? defaultTransactionDone(item.date) : item.done;
          return {
            ...item,
            done,
            doneAt: cashCompletionStamp(Boolean(done), createdAt),
          };
        });
        for (const item of items) item.createdAt = createdAt;
        // Lançamentos já efetuados impactam imediatamente o saldo da conta.
        const doneDelta = new Map<string, number>();
        for (const item of items) {
          if (!item.done || !item.accountId) continue;
          const signed =
            item.type === "receita" ? item.amount : item.type === "despesa" ? -item.amount : 0;
          if (signed !== 0) {
            doneDelta.set(item.accountId, (doneDelta.get(item.accountId) ?? 0) + signed);
          }
        }
        const doneAt = new Date().toISOString();
        mutate((s) => ({
          ...s,
          accounts:
            doneDelta.size > 0
              ? s.accounts.map((a) =>
                  doneDelta.has(a.id)
                    ? withBalanceStamp(
                        { ...a, initialBalance: (a.initialBalance || 0) + doneDelta.get(a.id)! },
                        doneAt,
                      )
                    : a,
                )
              : s.accounts,
          transactions: [...s.transactions, ...items],
        }));
      },
      updateTransaction: (id, patch) =>
        mutate((s) => ({
          ...s,
          transactions: s.transactions.map((t) => (t.id === id ? { ...t, ...patch } : t)),
        })),
      updateTransactionScope: (id, patch, scope) =>
        mutate((s) => {
          const base = s.transactions.find((t) => t.id === id);
          if (!base) return s;
          if (scope === "one" || !base.groupId) {
            return {
              ...s,
              transactions: s.transactions.map((t) => (t.id === id ? { ...t, ...patch } : t)),
            };
          }
          const inGroup = (t: Transaction) =>
            t.groupId === base.groupId && (scope === "all" || t.date >= base.date);
          return {
            ...s,
            transactions: s.transactions.map((t) => {
              if (t.id === id) return { ...t, ...patch };
              if (!inGroup(t)) return t;
              // Mantém a data original de cada ocorrência: só o dia acompanha a edição.
              const { date, ...rest } = patch;
              const next = { ...t, ...rest };
              if (date) {
                const y = Number(t.date.slice(0, 4));
                const m = Number(t.date.slice(5, 7)) - 1;
                const d = Math.min(Number(date.slice(8, 10)) || 1, daysInMonth(y, m));
                next.date = isoDate(y, m, d);
              }
              return next;
            }),
          };
        }),
      makeTransactionRecurring: (id, months) =>
        mutate((s) => {
          const base = s.transactions.find((t) => t.id === id);
          if (!base) return s;
          const year = Number(base.date.slice(0, 4));
          const month = clampMonth(Number(base.date.slice(5, 7)) - 1);
          const day = base.date.slice(8, 10);
          const group = base.groupId || uid();
          const taken = new Set(
            s.transactions.filter((t) => t.groupId === group).map((t) => t.date.slice(0, 7)),
          );
          // `months` conta o mês base; sem valor, repete até dezembro de 2027.
          const room = horizonEndRel(year) - month + 1;
          const total = Math.max(1, Math.min(months ?? room, room));
          const extra: Transaction[] = [];
          const createdAt = new Date().toISOString();
          for (let m = month + 1; m < month + total; m++) {
            const iso = isoDate(year, m, 1).slice(0, 8) + day;
            if (taken.has(iso.slice(0, 7))) continue;
            if (base.type === "despesa" || base.type === "receita") {
              const done = defaultTransactionDone(iso);
              extra.push({ ...base, id: uid(), groupId: group, date: iso, createdAt, done, doneAt: cashCompletionStamp(done, createdAt) });
            } else {
              extra.push({ ...base, id: uid(), groupId: group, date: iso });
            }
          }

          return {
            ...s,
            transactions: [
              ...s.transactions.map((t) => (t.id === id ? { ...t, groupId: group } : t)),
              ...extra,
            ],
          };
        }),
      toggleTransactionDone: (id) =>
        mutate((s) => {
          const tx = s.transactions.find((t) => t.id === id);
          if (!tx) return s;
          const willBeDone = !tx.done;
          // Ao concluir, o valor sai (despesa) ou entra (receita) no saldo da conta.
          // Ao reabrir, o efeito é revertido.
          const signed =
            tx.type === "receita" ? tx.amount : tx.type === "despesa" ? -tx.amount : 0;
          const delta = willBeDone ? signed : -signed;
          return {
            ...s,
            accounts:
              tx.accountId && delta !== 0
                ? s.accounts.map((a) =>
                    a.id === tx.accountId
                      ? withBalanceStamp(
                          { ...a, initialBalance: (a.initialBalance || 0) + delta },
                          new Date().toISOString(),
                        )
                      : a,
                  )
                : s.accounts,
            transactions: s.transactions.map((t) =>
              t.id === id
                ? willBeDone
                  ? { ...t, done: true, doneAt: cashCompletionStamp(true, new Date().toISOString()) }
                  : { ...t, done: false, doneAt: undefined }
                : t,
            ),
          };
        }),
      updateTransactionsByCategory: (categoryId, patch) =>
        mutate((s) => ({
          ...s,
          transactions: s.transactions.map((t) =>
            t.categoryId === categoryId ? { ...t, ...patch } : t,
          ),
        })),

      removeTransaction: (id) =>
        mutate((s) => ({ ...s, transactions: s.transactions.filter((t) => t.id !== id) })),
      removeTransactionScope: (id, scope) =>
        mutate((s) => {
          const base = s.transactions.find((t) => t.id === id);
          if (!base) return s;
          const shouldRemove = (t: Transaction) => {
            if (t.id === id) return true;
            if (!base.groupId || t.groupId !== base.groupId) return false;
            if (scope === "all") return true;
            if (scope === "future") return t.date >= base.date;
            return false;
          };
          return { ...s, transactions: s.transactions.filter((t) => !shouldRemove(t)) };
        }),
      removeTransactions: (ids) => {
        if (ids.length === 0) return;
        const set = new Set(ids);
        mutate((s) => ({ ...s, transactions: s.transactions.filter((t) => !set.has(t.id)) }));
      },
      restoreTransactions: (items) => {
        if (items.length === 0) return;
        mutate((s) => {
          const existing = new Set(s.transactions.map((t) => t.id));
          return { ...s, transactions: [...s.transactions, ...items.filter((t) => !existing.has(t.id))] };
        });
      },
      addAccount: (a) =>
        mutate((s) => ({
          ...s,
          accounts: [
            ...s.accounts,
            withBalanceStamp({ ...a, id: uid() }, new Date().toISOString()),
          ],
        })),
      updateAccount: (id, patch) =>
        mutate((s) => ({
          ...s,
          accounts: s.accounts.map((a) =>
            a.id === id ? patchAccount(a, patch, new Date().toISOString()) : a,
          ),
        })),
      removeAccount: (id) =>
        mutate((s) => ({ ...s, accounts: s.accounts.filter((a) => a.id !== id) })),
      addCategory: (c) => {
        const id = uid();
        mutate((s) => ({ ...s, categories: [...s.categories, { ...c, id }] }));
        return id;
      },

      updateCategory: (id, patch) =>
        mutate((s) => ({
          ...s,
          categories: s.categories.map((c) => (c.id === id ? { ...c, ...patch } : c)),
        })),
      removeCategory: (id) =>
        mutate((s) => ({
          ...s,
          categories: s.categories.filter((c) => c.id !== id),
          transactions: s.transactions.filter((t) => t.categoryId !== id),
          cardEntries: s.cardEntries
            .filter((e) => e.cardId !== id)
            .map((e) => (e.categoryId === id ? { ...e, categoryId: undefined } : e)),
        })),
      addScenario: (sc) =>
        mutate((s) => ({ ...s, scenarios: [...s.scenarios, { ...sc, id: uid(), enabled: false }] })),
      toggleScenario: (id) =>
        mutate((s) => ({
          ...s,
          scenarios: s.scenarios.map((x) => (x.id === id ? { ...x, enabled: !x.enabled } : x)),
        })),
      removeScenario: (id) =>
        mutate((s) => ({
          ...s,
          scenarios: s.scenarios.filter((x) => x.id !== id),
          transactions: s.transactions.filter((t) => t.scenarioId !== id),
        })),
      addCardEntry: (e) => {
        const amount = Number(e.amount);
        // Estornos importados do CSV entram negativos e descontam da categoria.
        const isRefund = amount < 0 && !!e.groupId?.startsWith("csv:");
        if (!Number.isFinite(amount) || amount === 0 || (amount < 0 && !isRefund)) return;
        const id = uid();
        mutate((s) => ({
          ...s,
          cardEntries: [...s.cardEntries, {
            ...e,
            amount,
            id,
            createdAt: new Date().toISOString(),
            // A partir de agora, só o valor manual da fatura altera o total.
            ...(e.description !== MANUAL_USED_LABEL ? { offTotal: true } : {}),
          }],
        }));
        return id;
      },
      updateCardEntry: (id, patch) =>
        mutate((s) => ({
          ...s,
          cardEntries: s.cardEntries.map((e) => (e.id === id ? { ...e, ...patch } : e)),
        })),
      updateCardEntryScope: (id, patch, scope) =>
        mutate((s) => {
          const base = s.cardEntries.find((e) => e.id === id);
          if (!base) return s;
          if (scope === "one") {
            return {
              ...s,
              cardEntries: s.cardEntries.map((e) => (e.id === id ? { ...e, ...patch } : e)),
            };
          }
          const ids = new Set(cardEntrySeries(base, s.cardEntries, scope).map((e) => e.id));
          return {
            ...s,
            cardEntries: s.cardEntries.map((e) => {
              if (!ids.has(e.id)) return e;
              const { month, ...rest } = patch;
              if (e.id === id) return { ...e, ...patch };
              // Parcelas mantêm o próprio "n/N" ao renomear a série.
              const own = e.description.match(/\s\d+\/\d+$/)?.[0];
              if (rest.description !== undefined && own) {
                rest.description = rest.description.replace(/\s\d+\/\d+$/, "") + own;
              }
              return { ...e, ...rest };
            }),
          };
        }),
      removeCardEntry: (id) =>
        mutate((s) => ({ ...s, cardEntries: s.cardEntries.filter((e) => e.id !== id) })),
      removeCardEntryScope: (id, scope) =>
        mutate((s) => {
          const base = s.cardEntries.find((e) => e.id === id);
          if (!base) return s;
          const shouldRemove = (e: CardEntry) => {
            if (e.id === id) return true;
            if (!base.groupId || e.groupId !== base.groupId) return false;
            if (scope === "all") return true;
            if (scope === "future") return e.month >= base.month;
            return false;
          };
          return { ...s, cardEntries: s.cardEntries.filter((e) => !shouldRemove(e)) };
        }),
      removeCardEntries: (ids) => {
        if (ids.length === 0) return;
        const set = new Set(ids);
        mutate((s) => ({ ...s, cardEntries: s.cardEntries.filter((e) => !set.has(e.id)) }));
      },
      restoreCardEntries: (items) => {
        if (items.length === 0) return;
        mutate((s) => {
          const existing = new Set(s.cardEntries.map((e) => e.id));
          return { ...s, cardEntries: [...s.cardEntries, ...items.filter((e) => !existing.has(e.id))] };
        });
      },
      addTask: (text) => {
        const clean = text.trim();
        if (!clean) return;
        mutate((s) => ({
          ...s,
          tasks: [
            ...(s.tasks ?? []),
            { id: uid(), text: clean, done: false, createdAt: new Date().toISOString() },
          ],
        }));
      },
      toggleTask: (id) =>
        mutate((s) => ({
          ...s,
          tasks: (s.tasks ?? []).map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
        })),
      updateTask: (id, text) =>
        mutate((s) => ({ ...s, tasks: renameTaskById(s.tasks ?? [], id, text) })),
      removeTask: (id) =>
        mutate((s) => ({ ...s, tasks: (s.tasks ?? []).filter((t) => t.id !== id) })),
      reorderTasks: (orderedIds) =>
        mutate((s) => ({ ...s, tasks: reorderTasksByIds(s.tasks ?? [], orderedIds) })),
      replaceState: (next) => mutate(() => normalizeState(next)),
      reset: () => mutate(() => getDefaultState()),

    };
  }, []);

  const value = useMemo<FinanceContextValue>(() => ({
    ...state,
    ...actions,
    workspaceId,
    shareUrl: workspaceId ? workspaceUrl(workspaceId) : "",
    syncStatus,
    refreshFromCloud,
  }), [state, actions, workspaceId, syncStatus, refreshFromCloud]);

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance() {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error("useFinance deve ser usado dentro de FinanceProvider");
  return ctx;
}
