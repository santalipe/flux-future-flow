import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type {
  Account,
  Category,
  FinanceState,
  Goal,
  Scenario,
  Transaction,
  TxType,
} from "./types";
import { currentDateParts, isoDate } from "./calc";
import {
  fetchWorkspaceState,
  resolveWorkspaceId,
  saveWorkspaceState,
  workspaceUrl,
} from "./cloud";

const STORAGE_KEY = "finapp.state.v2";

const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);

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

function seedTransactions(): Transaction[] {
  const now = currentDateParts();
  const y = now.year;
  const m = now.month;
  const txs: Transaction[] = [];
  // last month and current month history + recurrences until dec
  const salaryGroup = uid();
  const nubankGroup = uid();
  const itauGroup = uid();
  const interGroup = uid();
  const avistaGroup = uid();
  for (let i = 0; i <= 11 - m; i++) {
    const mm = m + i;
    if (mm > 11) break;
    txs.push({
      id: uid(), type: "receita", description: "Salário", amount: 9500,
      date: isoDate(y, mm, 1), categoryId: "cat-salario", accountId: "acc-itau", groupId: salaryGroup,
    });
    txs.push({
      id: uid(), type: "despesa", description: "Fatura Nubank", amount: 1800,
      date: isoDate(y, mm, 1), categoryId: "cat-cartao-nubank", accountId: "acc-nubank", groupId: nubankGroup,
    });
    txs.push({
      id: uid(), type: "despesa", description: "Fatura Itaú", amount: 1200,
      date: isoDate(y, mm, 1), categoryId: "cat-cartao-itau", accountId: "acc-itau", groupId: itauGroup,
    });
    txs.push({
      id: uid(), type: "despesa", description: "Fatura Inter", amount: 900,
      date: isoDate(y, mm, 1), categoryId: "cat-cartao-inter", accountId: "acc-itau", groupId: interGroup,
    });
    txs.push({
      id: uid(), type: "despesa", description: "Gastos à vista", amount: 1600,
      date: isoDate(y, mm, 1), categoryId: "cat-avista", accountId: "acc-nubank", groupId: avistaGroup,
    });
    txs.push({
      id: uid(), type: "investimento", description: "Aporte mensal", amount: 1500,
      date: isoDate(y, mm, 1), categoryId: "cat-invest", accountId: "acc-itau", toAccountId: "acc-invest",
    });
  }
  return txs;
}

const defaultScenarios: Scenario[] = [
  { id: "sc-carro", name: "Comprar carro em setembro", enabled: false, color: "#5b6cff",
    description: "Entrada + parcelas de financiamento" },
  { id: "sc-bonus", name: "Bônus em novembro", enabled: false, color: "#22c55e",
    description: "Recebimento único" },
];

// Built lazily: seeding uses crypto.randomUUID()/Math.random(), which the edge
// runtime forbids at module scope. Never turn this back into a module constant.
let cachedDefaultState: FinanceState | undefined;

function getDefaultState(): FinanceState {
  if (!cachedDefaultState) {
    cachedDefaultState = {
      accounts: defaultAccounts,
      categories: defaultCategories,
      transactions: seedTransactions(),
      scenarios: defaultScenarios,
      goals: [
        { id: "g1", name: "Reserva de emergência", target: 30000, deadline: `${currentDateParts().year}-12-31`, color: "#22c55e" },
      ],
    };
  }
  return cachedDefaultState;
}

function load(): FinanceState {
  if (typeof window === "undefined") return getDefaultState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultState();
    return normalizeState(JSON.parse(raw));
  } catch {
    return getDefaultState();
  }
}

function normalizeState(value: unknown): FinanceState {
  if (!value || typeof value !== "object" || Array.isArray(value)) return getDefaultState();
  const saved = value as Partial<Record<keyof FinanceState, unknown>>;

  const accounts = Array.isArray(saved.accounts)
    ? saved.accounts.filter(isAccount)
    : getDefaultState().accounts;
  const categories = Array.isArray(saved.categories)
    ? saved.categories.filter(isCategory)
    : getDefaultState().categories;
  const scenarios = Array.isArray(saved.scenarios)
    ? saved.scenarios.filter(isScenario)
    : getDefaultState().scenarios;
  const goals = Array.isArray(saved.goals) ? saved.goals.filter(isGoal) : getDefaultState().goals;
  const transactions = Array.isArray(saved.transactions)
    ? saved.transactions.filter(isTransaction)
    : getDefaultState().transactions;

  return { accounts, categories, transactions, scenarios, goals };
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

function isGoal(value: unknown): value is Goal {
  return isRecord(value)
    && typeof value.id === "string"
    && typeof value.name === "string"
    && typeof value.target === "number"
    && Number.isFinite(value.target)
    && typeof value.deadline === "string"
    && typeof value.color === "string";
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

function save(state: FinanceState) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    // Storage can be unavailable or full (notably in private browsing).
    // Persistence failure must never take down the finance interface.
    console.warn("Não foi possível salvar os dados financeiros localmente.", error);
  }
}

interface FinanceContextValue extends FinanceState {
  addTransaction: (t: Omit<Transaction, "id"> & { recurrence?: "none" | "monthly"; recurrenceMonths?: number; installments?: number }) => void;
  updateTransaction: (id: string, patch: Partial<Transaction>) => void;
  removeTransaction: (id: string) => void;
  addAccount: (a: Omit<Account, "id">) => void;
  updateAccount: (id: string, patch: Partial<Account>) => void;
  removeAccount: (id: string) => void;
  addCategory: (c: Omit<Category, "id">) => void;
  updateCategory: (id: string, patch: Partial<Category>) => void;
  removeCategory: (id: string) => void;
  addScenario: (s: Omit<Scenario, "id" | "enabled">) => string;
  toggleScenario: (id: string) => void;
  removeScenario: (id: string) => void;
  addGoal: (g: Omit<Goal, "id">) => void;
  removeGoal: (id: string) => void;
  reset: () => void;
  makeId: () => string;
  workspaceId: string;
  shareUrl: string;
  syncStatus: SyncStatus;
  refreshFromCloud: () => void;
}

export type SyncStatus = "idle" | "loading" | "saving" | "synced" | "error";

const FinanceContext = createContext<FinanceContextValue | null>(null);

export function FinanceProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<FinanceState>(getDefaultState());
  const [hydrated, setHydrated] = useState(false);
  const [workspaceId, setWorkspaceId] = useState("");
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("loading");
  const skipNextPush = useRef(true);

  useEffect(() => {
    let cancelled = false;
    const id = resolveWorkspaceId();
    setWorkspaceId(id);
    const local = load();

    (async () => {
      try {
        const remote = await fetchWorkspaceState(id);
        if (cancelled) return;
        if (remote && remote.state && Object.keys(remote.state as object).length > 0) {
          skipNextPush.current = true;
          setState(normalizeState(remote.state));
          setSyncStatus("synced");
        } else {
          // Primeiro acesso deste link: publica o que existe localmente.
          setState(local);
          await saveWorkspaceState(id, local);
          if (!cancelled) setSyncStatus("synced");
        }
      } catch (error) {
        console.warn("Não foi possível sincronizar com a nuvem.", error);
        if (cancelled) return;
        skipNextPush.current = true;
        setState(local);
        setSyncStatus("error");
      } finally {
        if (!cancelled) setHydrated(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (hydrated) save(state);
  }, [state, hydrated]);

  // Salva na nuvem com debounce a cada alteração local.
  useEffect(() => {
    if (!hydrated || !workspaceId) return;
    if (skipNextPush.current) {
      skipNextPush.current = false;
      return;
    }
    setSyncStatus("saving");
    const timer = window.setTimeout(() => {
      saveWorkspaceState(workspaceId, state)
        .then(() => setSyncStatus("synced"))
        .catch((error) => {
          console.warn("Falha ao salvar na nuvem.", error);
          setSyncStatus("error");
        });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [state, hydrated, workspaceId]);

  const refreshFromCloud = useMemo(
    () => () => {
      if (!workspaceId) return;
      setSyncStatus("loading");
      fetchWorkspaceState(workspaceId)
        .then((remote) => {
          if (remote?.state && Object.keys(remote.state as object).length > 0) {
            skipNextPush.current = true;
            setState(normalizeState(remote.state));
          }
          setSyncStatus("synced");
        })
        .catch(() => setSyncStatus("error"));
    },
    [workspaceId],
  );

  // Ao voltar para a aba, busca a versão mais recente (outro aparelho pode ter editado).
  useEffect(() => {
    if (!hydrated || !workspaceId) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") refreshFromCloud();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [hydrated, workspaceId, refreshFromCloud]);

  const value = useMemo<FinanceContextValue>(() => ({
    ...state,
    makeId: uid,
    workspaceId,
    shareUrl: workspaceId ? workspaceUrl(workspaceId) : "",
    syncStatus,
    refreshFromCloud,
    addTransaction: (t) => {
      setState((s) => {
        const group = t.groupId || uid();
        const list: Transaction[] = [];
        const [y, month] = t.date.split("-").map(Number);
        const mo = month - 1;
        // Lançamentos são mensais: sempre normalizados para o dia 1 do mês.
        const iso = (yy: number, mm: number) => isoDate(yy, mm, 1);
        const monthsLeft = 11 - mo;
        if (t.recurrence === "monthly") {
          const count = t.recurrenceMonths ?? monthsLeft + 1;
          for (let i = 0; i < count; i++) {
            list.push({ ...t, id: uid(), groupId: group, date: iso(y, mo + i) });
          }
        } else if (t.installments && t.installments > 1) {
          const per = +(t.amount / t.installments).toFixed(2);
          for (let i = 0; i < t.installments; i++) {
            list.push({
              ...t, id: uid(), groupId: group, amount: per,
              description: `${t.description} (${i + 1}/${t.installments})`,
              date: iso(y, mo + i),
            });
          }
        } else {
          list.push({ ...t, id: uid(), date: iso(y, mo) });
        }
        return { ...s, transactions: [...s.transactions, ...list] };
      });
    },
    updateTransaction: (id, patch) =>
      setState((s) => ({
        ...s,
        transactions: s.transactions.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      })),
    removeTransaction: (id) =>
      setState((s) => ({ ...s, transactions: s.transactions.filter((t) => t.id !== id) })),
    addAccount: (a) =>
      setState((s) => ({ ...s, accounts: [...s.accounts, { ...a, id: uid() }] })),
    updateAccount: (id, patch) =>
      setState((s) => ({
        ...s,
        accounts: s.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)),
      })),
    removeAccount: (id) =>
      setState((s) => ({ ...s, accounts: s.accounts.filter((a) => a.id !== id) })),
    addCategory: (c) =>
      setState((s) => ({ ...s, categories: [...s.categories, { ...c, id: uid() }] })),
    updateCategory: (id, patch) =>
      setState((s) => ({
        ...s,
        categories: s.categories.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      })),
    removeCategory: (id) =>
      setState((s) => ({
        ...s,
        categories: s.categories.filter((c) => c.id !== id),
        transactions: s.transactions.filter((t) => t.categoryId !== id),
      })),
    addScenario: (sc) => {
      const id = uid();
      setState((s) => ({ ...s, scenarios: [...s.scenarios, { ...sc, id, enabled: false }] }));
      return id;
    },
    toggleScenario: (id) =>
      setState((s) => ({
        ...s,
        scenarios: s.scenarios.map((x) => (x.id === id ? { ...x, enabled: !x.enabled } : x)),
      })),
    removeScenario: (id) =>
      setState((s) => ({
        ...s,
        scenarios: s.scenarios.filter((x) => x.id !== id),
        transactions: s.transactions.filter((t) => t.scenarioId !== id),
      })),
    addGoal: (g) => setState((s) => ({ ...s, goals: [...s.goals, { ...g, id: uid() }] })),
    removeGoal: (id) => setState((s) => ({ ...s, goals: s.goals.filter((g) => g.id !== id) })),
    reset: () => setState(getDefaultState()),
  }), [state, workspaceId, syncStatus, refreshFromCloud]);

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance() {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error("useFinance must be used within FinanceProvider");
  return ctx;
}

export type { TxType };