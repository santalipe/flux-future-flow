import {
  createContext,
  useContext,
  useEffect,
  useMemo,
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

const STORAGE_KEY = "finapp.state.v1";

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
  { id: "cat-mercado", name: "Mercado", kind: "despesa", color: "#ef4444" },
  { id: "cat-restaurante", name: "Restaurantes", kind: "despesa", color: "#f97316" },
  { id: "cat-moradia", name: "Moradia", kind: "despesa", color: "#a855f7" },
  { id: "cat-transporte", name: "Transporte", kind: "despesa", color: "#eab308" },
  { id: "cat-saude", name: "Saúde", kind: "despesa", color: "#14b8a6" },
  { id: "cat-educacao", name: "Educação", kind: "despesa", color: "#6366f1" },
  { id: "cat-lazer", name: "Lazer", kind: "despesa", color: "#ec4899" },
  { id: "cat-viagens", name: "Viagens", kind: "despesa", color: "#f43f5e" },
  { id: "cat-invest", name: "Investimentos", kind: "despesa", color: "#5b6cff" },
  { id: "cat-outros", name: "Outros", kind: "both", color: "#94a3b8" },
];

function seedTransactions(): Transaction[] {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const iso = (yy: number, mm: number, d: number) =>
    `${yy}-${String(mm + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const txs: Transaction[] = [];
  // last month and current month history + recurrences until dec
  const salaryGroup = uid();
  const rentGroup = uid();
  const marketGroup = uid();
  for (let i = 0; i <= 11 - m; i++) {
    const mm = m + i;
    if (mm > 11) break;
    txs.push({
      id: uid(), type: "receita", description: "Salário", amount: 9500,
      date: iso(y, mm, 5), categoryId: "cat-salario", accountId: "acc-itau", groupId: salaryGroup,
    });
    txs.push({
      id: uid(), type: "despesa", description: "Aluguel", amount: 2800,
      date: iso(y, mm, 10), categoryId: "cat-moradia", accountId: "acc-itau", groupId: rentGroup,
    });
    txs.push({
      id: uid(), type: "despesa", description: "Mercado", amount: 1400,
      date: iso(y, mm, 15), categoryId: "cat-mercado", accountId: "acc-nubank", groupId: marketGroup,
    });
    txs.push({
      id: uid(), type: "investimento", description: "Aporte mensal", amount: 1500,
      date: iso(y, mm, 20), categoryId: "cat-invest", accountId: "acc-itau", toAccountId: "acc-invest",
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

const defaultState: FinanceState = {
  accounts: defaultAccounts,
  categories: defaultCategories,
  transactions: seedTransactions(),
  scenarios: defaultScenarios,
  goals: [
    { id: "g1", name: "Reserva de emergência", target: 30000, deadline: `${new Date().getFullYear()}-12-31`, color: "#22c55e" },
  ],
};

function load(): FinanceState {
  if (typeof window === "undefined") return defaultState;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState;
    const parsed = JSON.parse(raw) as FinanceState;
    return { ...defaultState, ...parsed };
  } catch {
    return defaultState;
  }
}

function save(state: FinanceState) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

interface FinanceContextValue extends FinanceState {
  addTransaction: (t: Omit<Transaction, "id"> & { recurrence?: "none" | "monthly"; recurrenceMonths?: number; installments?: number }) => void;
  updateTransaction: (id: string, patch: Partial<Transaction>) => void;
  removeTransaction: (id: string) => void;
  addAccount: (a: Omit<Account, "id">) => void;
  updateAccount: (id: string, patch: Partial<Account>) => void;
  removeAccount: (id: string) => void;
  addCategory: (c: Omit<Category, "id">) => void;
  addScenario: (s: Omit<Scenario, "id" | "enabled">) => string;
  toggleScenario: (id: string) => void;
  removeScenario: (id: string) => void;
  addGoal: (g: Omit<Goal, "id">) => void;
  removeGoal: (id: string) => void;
  reset: () => void;
  makeId: () => string;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

export function FinanceProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<FinanceState>(defaultState);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setState(load());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) save(state);
  }, [state, hydrated]);

  const value = useMemo<FinanceContextValue>(() => ({
    ...state,
    makeId: uid,
    addTransaction: (t) => {
      setState((s) => {
        const group = t.groupId || uid();
        const list: Transaction[] = [];
        const base = new Date(t.date);
        const y = base.getFullYear();
        const mo = base.getMonth();
        const day = base.getDate();
        const iso = (yy: number, mm: number, d: number) =>
          `${yy}-${String(mm + 1).padStart(2, "0")}-${String(Math.min(d, 28)).padStart(2, "0")}`;
        const monthsLeft = 11 - mo;
        if (t.recurrence === "monthly") {
          const count = t.recurrenceMonths ?? monthsLeft + 1;
          for (let i = 0; i < count; i++) {
            list.push({ ...t, id: uid(), groupId: group, date: iso(y, mo + i, day) });
          }
        } else if (t.installments && t.installments > 1) {
          const per = +(t.amount / t.installments).toFixed(2);
          for (let i = 0; i < t.installments; i++) {
            list.push({
              ...t, id: uid(), groupId: group, amount: per,
              description: `${t.description} (${i + 1}/${t.installments})`,
              date: iso(y, mo + i, day),
            });
          }
        } else {
          list.push({ ...t, id: uid() });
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
    reset: () => setState(defaultState),
  }), [state]);

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance() {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error("useFinance must be used within FinanceProvider");
  return ctx;
}

export type { TxType };