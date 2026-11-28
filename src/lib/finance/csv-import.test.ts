import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { invoiceTotal, mergePurchases, parseInvoiceCsv, purchaseGroups } from "./csv-import";
import { cardEntryDateLabel, purchaseDateFields } from "./csv-import";

const csv = `date,title,amount
2026-10-15,Uber,25.00
2026-10-15,Uber,25.00
2026-10-16,Pagamento recebido,-1500.00`;

describe("data original das compras categorizadas", () => {
  const entry = { id: "e", cardId: "card", month: "2026-12", description: "Compra", amount: 25, status: "usado" as const, groupId: "csv:card|2026-11-04|compra|25.00|1", createdAt: "2026-11-26T21:45:00Z" };
  it("sem hora no CSV usa a data da compra, não a data/hora da categorização", () => {
    const purchase = parseInvoiceCsv("date,title,amount\n2026-11-04,Compra,25")[0];
    assert.ok(purchase);
    assert.deepEqual(purchaseDateFields(purchase), { purchaseDate: "2026-11-04" });
    assert.equal(cardEntryDateLabel({ ...entry, ...purchaseDateFields(purchase) }), "04/11");
  });
  it("preserva hora embutida na data sem converter o fuso", () => {
    const purchase = parseInvoiceCsv("date,title,amount\n2026-11-04T23:42:15-03:00,Compra,25")[0];
    assert.ok(purchase);
    assert.equal(cardEntryDateLabel({ ...entry, ...purchaseDateFields(purchase) }), "04/11 23:42");
  });
  it("preserva hora de coluna separada inclusive meia-noite", () => {
    const purchase = parseInvoiceCsv("data;hora;título;valor\n04/11/2026;00:00;Compra;25")[0];
    assert.ok(purchase);
    assert.equal(cardEntryDateLabel({ ...entry, ...purchaseDateFields(purchase) }), "04/11 00:00");
  });
  it("recupera data histórica do identificador sem exibir hora inventada", () => {
    assert.equal(cardEntryDateLabel(entry), "04/11");
    assert.equal(cardEntryDateLabel({ ...entry, groupId: "csv:2026-10-08|mercado|320.00|1" }), "08/10");
  });
  it("reimportar atualiza horário sem duplicar nem trocar o identificador", () => {
    const first = parseInvoiceCsv("date,title,amount\n2026-11-04,Compra,25");
    const next = parseInvoiceCsv("date,time,title,amount\n2026-11-04,18:30,Compra,25");
    const merged = mergePurchases(first, next);
    assert.equal(merged.added.length, 0);
    assert.equal(merged.merged[0]?.id, first[0]?.id);
    assert.equal(merged.merged[0]?.time, "18:30");
  });
  it("ajuste confirmado da data preserva também a hora original", () => {
    const first = parseInvoiceCsv("date,title,amount\n2026-11-04,Compra,25");
    const next = parseInvoiceCsv("date,time,title,amount\n2026-11-05,09:15,Compra,25");
    const merged = mergePurchases(first, next);
    assert.equal(merged.shifted.length, 1);
    assert.equal(merged.merged[0]?.date, "2026-11-05");
    assert.equal(merged.merged[0]?.time, "09:15");
  });
});

describe("agrupamentos de compras importadas", () => {
  const rows = parseInvoiceCsv("date,title,amount\n2026-11-01,Categorizada,100\n2026-11-02,Pendente,25.50\n2026-11-03,Ignorada,40\n2026-11-04,Estorno,-10");
  const groups = purchaseGroups(rows, (p) => p.description === "Categorizada", (p) => ["Categorizada", "Ignorada", "Estorno"].includes(p.description));
  it("limpar desconsideradas preserva todas as categorizadas e pendentes", () => {
    assert.deepEqual(groups.withoutIgnored.map((p) => p.description), ["Categorizada", "Pendente"]);
  });
  it("total pendente exclui categorizadas e desconsideradas", () => {
    assert.equal(groups.pendingTotal, 25.5);
  });
  it("total desconsiderado inclui créditos negativos e exclui categorizadas", () => {
    assert.equal(groups.ignoredTotal, 30);
  });
});

describe("csv import", () => {
  it("keeps two equal purchases on the same day", () => {
    assert.equal(parseInvoiceCsv(csv).length, 2);
  });
  it("ignores payments (negative values)", () => {
    assert.equal(parseInvoiceCsv(csv).some((p) => p.description.startsWith("Pagamento")), false);
  });
  it("re-importing the same file adds nothing", () => {
    const first = parseInvoiceCsv(csv);
    assert.equal(mergePurchases(first, parseInvoiceCsv(csv)).added.length, 0);
  });
  it("adds only the new occurrence", () => {
    const first = parseInvoiceCsv(csv);
    const more = parseInvoiceCsv(csv + "\n2026-10-15,Uber,25.00");
    assert.equal(mergePurchases(first, more).added.length, 1);
  });
  it("diz quais compras entraram, para marcar as novas", () => {
    const first = parseInvoiceCsv(csv);
    const more = parseInvoiceCsv(csv + "\n2026-10-15,Uber,25.00");
    assert.deepEqual(mergePurchases(first, more).added.map((p) => p.id), ["2026-10-15|uber|25.00|3"]);
  });
  it("reads Portuguese headers with ; and comma decimals", () => {
    const p = parseInvoiceCsv("data;título;valor\n15/10/2026;Café;1.234,50");
    assert.equal(p[0].date, "2026-10-15");
    assert.equal(p[0].amount, 1234.5);
  });
  it("lê formato comum de outros bancos (lançamento / valor (R$)) e ignora pagamento de fatura", () => {
    const p = parseInvoiceCsv("data;lançamento;valor (R$)\n10/11/2026;Restaurante;120,50\n11/11/2026;Pagamento de fatura;-1200,00");
    assert.equal(p.length, 1);
    assert.equal(p[0]?.description, "Restaurante");
    assert.equal(p[0]?.amount, 120.5);
  });
  it("total da fatura soma todas as compras do arquivo", () => {
    assert.equal(invoiceTotal(parseInvoiceCsv(csv)), 50);
  });
  it("dispensar uma compra não muda o total da fatura importada", () => {
    const items = parseInvoiceCsv(csv);
    assert.equal(invoiceTotal(items), invoiceTotal(items.slice(0, 1)) + items[1].amount);
  });
});

import { csvFileTotal as _fileTotal } from "./csv-import";
describe("csvFileTotal", () => {
  it("soma todas as linhas do arquivo, inclusive estornos", () => {
    assert.equal(_fileTotal("date,title,amount\n2026-11-01,A,100.50\n2026-11-02,Estorno,-20.25\n"), 80.25);
  });
});

import { test as t2 } from "node:test";
import assert2 from "node:assert/strict";
import { parseInvoiceCsv as p2, csvFileTotal as c2 } from "./csv-import";
t2("keeps negative refunds but drops 'Pagamento recebido'", () => {
  const csv = "date,title,amount\n2026-11-01,Mercado,100\n2026-11-02,Estorno Loja,-20\n2026-11-03,Pagamento recebido,-500";
  const rows = p2(csv);
  assert2.deepEqual(rows.map((r) => r.amount), [100, -20]);
  assert2.equal(c2(csv), 80);
});

import { describe as d3, it as i3 } from "node:test";
import a3 from "node:assert/strict";
import { mergePurchases as m3, parseInvoiceCsv as p3 } from "./csv-import";
d3("data ajustada pelo banco", () => {
  const h = "date,title,amount\n";
  i3("mesma compra que mudou de dia 04 para 05 não duplica e mantém o id", () => {
    const first = p3(h + "2026-11-04,Padaria,25.00");
    const r = m3(first, p3(h + "2026-11-05,Padaria,25.00"));
    a3.equal(r.added.length, 0);
    a3.equal(r.shifted.length, 1);
    a3.equal(r.merged.length, 1);
    a3.equal(r.merged[0].id, first[0].id);
    a3.equal(r.merged[0].date, "2026-11-05");
  });
  i3("compra idêntica no dia seguinte com a antiga ainda no arquivo é nova", () => {
    const first = p3(h + "2026-11-04,Padaria,25.00");
    const r = m3(first, p3(h + "2026-11-04,Padaria,25.00\n2026-11-05,Padaria,25.00"));
    a3.equal(r.added.length, 1);
    a3.equal(r.shifted.length, 0);
  });
});

it("data já confirmada não volta a ser avisada", async () => {
  const { mergePurchases } = await import("./csv-import");
  const a = { id: "2026-11-04|padaria|25.00|1", date: "2026-11-04", description: "Padaria", amount: 25 };
  const first = mergePurchases([a], [{ ...a, id: "2026-11-05|padaria|25.00|1", date: "2026-11-05" }]);
  assert.equal(first.shifted.length, 1);
  const again = mergePurchases(first.merged, [{ ...a, id: "2026-11-05|padaria|25.00|1", date: "2026-11-05" }]);
  assert.equal(again.shifted.length, 0);
  assert.equal(again.added.length, 0);
});

it("compra renomeada não vira nova", async () => {
  const { mergePurchases } = await import("./csv-import");
  const a = { id: "x", date: "2026-11-04", description: "PAD*XYZ", amount: 25 };
  const r = mergePurchases([a], [{ ...a, id: "y", description: "Padaria" }], 3, () => "Padaria");
  assert.equal(r.added.length, 0);
});
