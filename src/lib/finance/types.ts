export type TxType = "receita" | "despesa" | "transferencia" | "investimento";

export interface Transaction {
  id: string;
  type: TxType;
  description: string;
  amount: number; // always positive
  date: string; // ISO yyyy-mm-dd
  categoryId?: string;
  accountId: string;
  toAccountId?: string; // for transferencia
  notes?: string;
  tags?: string[];
  groupId?: string; // for recurrences / installments
  scenarioId?: string; // null = official
}

export interface Account {
  id: string;
  name: string;
  initialBalance: number;
  color: string;
  kind?: "conta" | "cartao" | "investimento" | "carteira";
}

export interface Category {
  id: string;
  name: string;
  kind: "receita" | "despesa" | "both";
  color: string;
  icon?: string;
  isCard?: boolean;
}

export interface Scenario {
  id: string;
  name: string;
  enabled: boolean;
  color: string;
  description?: string;
}

export interface Goal {
  id: string;
  name: string;
  target: number;
  deadline: string; // yyyy-mm-dd
  color: string;
}

export interface FinanceState {
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  scenarios: Scenario[];
  goals: Goal[];
}