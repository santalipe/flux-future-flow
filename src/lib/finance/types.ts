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
  done?: boolean; // concluído: já abatido do saldo, fora da projeção
  doneAt?: string; // ISO da conclusão
  createdAt?: string; // ISO com data e hora do registro
  transferBalanceApplied?: boolean; // marca transferências efetivamente aplicadas aos saldos
}

export interface Account {
  id: string;
  name: string;
  initialBalance: number;
  color: string;
  kind?: "conta" | "cartao" | "investimento" | "carteira";
  /** ISO de quando o saldo foi atualizado por último. */
  balanceUpdatedAt?: string;
}

export interface Category {
  id: string;
  name: string;
  kind: "receita" | "despesa" | "both";
  color: string;
  icon?: string;
  isCard?: boolean;
  /** Cartões: dia de vencimento da fatura. */
  dueDay?: number;
  /** Cartões: ordem de exibição. */
  order?: number;
}

export interface Scenario {
  id: string;
  name: string;
  enabled: boolean;
  color: string;
  description?: string;
}

/** Acompanhamento de fatura: gasto já usado ou previsto num cartão/mês. */
export interface CardEntry {
  id: string;
  cardId: string; // Category.id com isCard
  categoryId?: string; // categoria do item comprado no cartão
  month: string; // "YYYY-MM"
  description: string;
  amount: number;
  status: "usado" | "previsto";
  /** Ausente nos registros legados: orçamento se o nome coincide com a categoria, caso contrário gasto individual. */
  plannedKind?: "budget" | "expense";
  groupId?: string; // para parcelas / repetições mensais
  /** Itens novos: mexem nas categorias, mas não no total da fatura. */
  offTotal?: boolean;
  /** Data/hora ISO em que o item foi lançado. */
  createdAt?: string;
  /** Data original da compra no CSV, independente do mês da fatura. */
  purchaseDate?: string;
  /** Horário original da compra, apenas quando fornecido pelo CSV. */
  purchaseTime?: string;
}

/** Item da lista "a considerar". */
export interface Task {
  id: string;
  text: string;
  done: boolean;
  createdAt?: string;
}

export interface FinanceState {
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  scenarios: Scenario[];
  cardEntries: CardEntry[];
  /** Checklist da tela inicial; opcional por compatibilidade com estados salvos. */
  tasks?: Task[];
}