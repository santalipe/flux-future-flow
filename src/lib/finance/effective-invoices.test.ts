import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { categoryBreakdown, currentDateParts, effectiveTransactions, isoDate, projectMonths } from "./calc";
import { cardSummary, isVirtualInvoice } from "./cards";
import { cardCategoryTrend, NO_PLAN_ID } from "./card-category-trend";
import { cardCategoryRows } from "./card-category-rows";
import { matrixNetWorthSeries } from "./matrix-net-worth";
import { snapshotItems } from "./snapshot-diff";
import type { FinanceState } from "./types";

const now = currentDateParts();
const key = (offset: number) => isoDate(now.year, now.month + offset, 1).slice(0, 7);

function makeState(over: Partial<FinanceState> = {}): FinanceState {
  return {
    accounts: [{ id: "acc", name: "Conta", initialBalance: 5000, color: "#000", kind: "conta" }],
    categories: [
      { id: "c1", name: "Cartão Nubank", kind: "despesa", color: "#8a05be", isCard: true, dueDay: 10 },
      { id: "c2", name: "Cartão Itaú", kind: "despesa", color: "#ec7000", isCard: true, dueDay: 15 },
      { id: "mer", name: "Mercado", kind: "despesa", color: "#22c55e" },
    ],
    scenarios: [],
    transactions: [
      { id: "tx-c1", type: "despesa", description: "Fatura Nubank", amount: 1000, date: `${key(1)}-10`, categoryId: "c1", accountId: "acc" },
      { id: "tx-c2", type: "despesa", description: "Fatura Itaú", amount: 1000, date: `${key(1)}-15`, categoryId: "c2", accountId: "acc" },
    ],
    cardEntries: [
      // Nubank: usado 900 + previsto 500 = simulado 1400 > previsto 1000 (+400)
      { id: "e1", cardId: "c1", month: key(1), description: "Valor atual da fatura", amount: 900, status: "usado" },
      { id: "e2", cardId: "c1", month: key(1), categoryId: "mer", description: "Mercado", amount: 500, status: "previsto" },
      // Itaú: usado 300, simulado 300 <= previsto 1000 (mantém 1000)
      { id: "e3", cardId: "c2", month: key(1), description: "Valor atual da fatura", amount: 300, status: "usado" },
    ],
    ...over,
  };
}

describe("valor simulado acima do previsto nas despesas, projeções e gráficos", () => {
  it("usa o simulado nas despesas e projeção de saldo sem abater folga de outro cartão", () => {
    const s = makeState();
    const months = projectMonths(s);
    const m1 = months[1];
    assert.ok(m1);
    // Nubank 1400 (simulado) + Itaú 1000 (previsto) = 2400
    assert.equal(m1.despesas, 2400);
    assert.equal(m1.saldoFinal, 2600);
    assert.equal(matrixNetWorthSeries(s, [key(1)])[0], 2600);
    // Não altera os lançamentos originais armazenados
    assert.equal(s.transactions.find((t) => t.id === "tx-c1")?.amount, 1000);
  });

  it("mantém o previsto quando o simulado é menor ou igual", () => {
    const s = makeState({
      cardEntries: [
        { id: "e1", cardId: "c1", month: key(1), description: "Valor atual da fatura", amount: 600, status: "usado" },
        { id: "e2", cardId: "c1", month: key(1), categoryId: "mer", description: "Mercado", amount: 200, status: "previsto" },
      ],
    });
    const m1 = projectMonths(s)[1];
    assert.ok(m1);
    assert.equal(m1.despesas, 2000);
    assert.equal(m1.saldoFinal, 3000);
  });

  it("reflete o simulado nas despesas por categoria (à vista e cartão) e na fotografia", () => {
    const s = makeState();
    const vista = categoryBreakdown(s, now.month + 1);
    assert.equal(vista.find((x) => x.id === "c1")?.value, 1400);
    assert.equal(vista.find((x) => x.id === "c2")?.value, 1000);

    const cartao = cardCategoryRows(s, [key(1)], "planejado", "all");
    assert.equal(cartao.total, 2400);

    const snap = snapshotItems(s);
    const nubankSnap = snap.find((i) => i.name === "Fatura Nubank");
    assert.equal(nubankSnap?.v, -1400);
  });

  it("usa o efetivo (max previsto, simulado) por cartão nas barras do gráfico das faturas", () => {
    const s = makeState();
    assert.equal(cardSummary(s, key(1), "c1").effective, 1400);
    assert.equal(cardSummary(s, key(1), "c2").effective, 1000);
    assert.equal(cardSummary(s, key(1), "all").effective, 2400);

    const trendAll = cardCategoryTrend(s, [key(1)], key(0), "all", [key(1)]);
    assert.equal(trendAll.points[0]?.total, 2400);
    // Ainda cabe do Itaú (700) permanece em Sem planejamento mesmo com o Nubank estourado
    assert.equal(trendAll.points[0]?.values[NO_PLAN_ID], 700);

    const trendC1 = cardCategoryTrend(s, [key(1)], key(0), "c1", [key(1)]);
    assert.equal(trendC1.points[0]?.total, 1400);
    assert.equal(trendC1.points[0]?.values[NO_PLAN_ID], 0);
  });

  it("inclui fatura simulada de mês atual/futuro mesmo sem lançamento previsto, mas ignora mês passado", () => {
    const s = makeState({
      transactions: [],
      cardEntries: [
        { id: "past", cardId: "c1", month: key(-1), description: "Valor atual da fatura", amount: 500, status: "usado" },
        { id: "fut", cardId: "c1", month: key(1), categoryId: "mer", description: "Mercado", amount: 750, status: "previsto" },
      ],
    });
    const txs = effectiveTransactions(s);
    assert.equal(txs.length, 1);
    assert.equal(txs[0]?.amount, 750);
    assert.ok(txs[0] && isVirtualInvoice(txs[0]));
    assert.equal(projectMonths(s)[1]?.despesas, 750);
  });

  it("não infla nem recria fatura já concluída", () => {
    const s = makeState({
      transactions: [
        { id: "tx-c1", type: "despesa", description: "Fatura Nubank", amount: 1000, date: `${key(1)}-10`, categoryId: "c1", accountId: "acc", done: true },
      ],
      cardEntries: [
        { id: "e1", cardId: "c1", month: key(1), description: "Valor atual da fatura", amount: 900, status: "usado" },
        { id: "e2", cardId: "c1", month: key(1), categoryId: "mer", description: "Mercado", amount: 500, status: "previsto" },
      ],
    });
    // Com includeDone=false não aparece em categorias nem na projeção
    assert.equal(categoryBreakdown(s, now.month + 1, false).find((x) => x.id === "c1"), undefined);
    assert.equal(projectMonths(s)[1]?.despesas, 0);
    // Com includeDone=true mantém o valor pago (1000)
    assert.equal(categoryBreakdown(s, now.month + 1, true).find((x) => x.id === "c1")?.value, 1000);
  });
});