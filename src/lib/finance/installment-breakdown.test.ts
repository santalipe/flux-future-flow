import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { installmentBreakdown } from "./installment-breakdown";
import { cardCategoryTrend, INSTALLMENTS_ID } from "./card-category-trend";
import type { CardEntry, Category, FinanceState } from "./types";

const categories: Category[] = [
  { id: "a", name: "Cartão A", kind: "despesa", color: "", isCard: true },
  { id: "b", name: "Cartão B", kind: "despesa", color: "", isCard: true },
  { id: "tech", name: "Tecnologia", kind: "despesa", color: "" },
  { id: "parc", name: "Parcelas", kind: "despesa", color: "" },
];
const entries: CardEntry[] = [
  { id: "1", cardId: "a", categoryId: "tech", month: "2026-12", description: "Celular 2/10", amount: 100, status: "usado" },
  { id: "2", cardId: "a", categoryId: "parc", month: "2026-12", description: "Sofá 02/06", amount: 200, status: "previsto" },
  { id: "3", cardId: "a", categoryId: "parc", month: "2026-12", description: "Estorno", amount: -20, status: "usado" },
  { id: "4", cardId: "b", month: "2026-12", description: "Loja 1/3", amount: 50, status: "usado" },
  { id: "5", cardId: "a", categoryId: "tech", month: "2026-12", description: "Compra à vista", amount: 400, status: "usado" },
  { id: "6", cardId: "a", categoryId: "tech", month: "2027-01", description: "Celular 3/10", amount: 100, status: "usado" },
];
describe("composição gerencial das parcelas", () => {
  it("inclui parcelados e categoria Parcelas uma vez, mantendo estornos e os valores por status", () => {
    const result = installmentBreakdown(entries, categories, "2026-12");
    assert.equal(result.total, 330);
    assert.equal(result.used, 130);
    assert.equal(result.planned, 200);
    assert.equal(result.count, 4);
    assert.equal(result.categories.find((c) => c.id === "parc")?.total, 180);
  });
  it("filtra por cartão e por mês sem mover compras das categorias originais", () => {
    assert.equal(installmentBreakdown(entries, categories, "2026-12", "a").total, 280);
    assert.equal(installmentBreakdown(entries, categories, "2027-01").total, 100);
    assert.equal(entries.find((e) => e.id === "1")?.categoryId, "tech");
    assert.equal(installmentBreakdown(entries, categories, "2026-12").categories.find((c) => c.id === "uncategorized")?.name, "Sem categoria");
  });
  it("reúne numa mesma categoria os itens de cartões diferentes, sem quebra por fatura", () => {
    const mixed: CardEntry[] = [
      { id: "m1", cardId: "a", categoryId: "tech", month: "2026-12", description: "Celular 2/10", amount: 100, status: "usado" },
      { id: "m2", cardId: "b", categoryId: "tech", month: "2026-12", description: "Notebook 1/4", amount: 150, status: "usado" },
    ];
    const groups = installmentBreakdown(mixed, categories, "2026-12").categories;
    assert.equal(groups.length, 1);
    assert.equal(groups[0]?.total, 250);
    assert.equal(new Set(groups[0]?.entries.map((e) => e.cardId)).size, 2);
  });
  it("itens categorizados seguem a mesma seleção de parcelas do gráfico em ambos os tipos de mês", () => {
    const categorized = entries.filter((e) => e.categoryId);
    const state: FinanceState = { accounts: [], transactions: [], scenarios: [], categories, cardEntries: categorized };
    for (const future of [[], ["2026-12"]]) {
      const chart = cardCategoryTrend(state, ["2026-12"], "2026-11", "all", future);
      assert.equal(chart.points[0]?.values[INSTALLMENTS_ID], 280);
      assert.equal(chart.points[0]?.values[INSTALLMENTS_ID], installmentBreakdown(categorized, categories, "2026-12").total);
    }
  });
});
