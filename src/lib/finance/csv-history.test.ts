import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { recoverCsvDates, csvBucket, csvInvoiceBuckets, type CsvHistory } from "./csv-history";
import type { CardEntry } from "./types";

const entry: CardEntry = { id: "e", cardId: "card", month: "2026-12", categoryId: "food", description: "Renomeada", amount: 100, status: "usado", offTotal: true, groupId: "csv:card|2026-11-04|loja|100.00|1", createdAt: "2026-11-26T21:45:00Z" };
const history: CsvHistory = { purchases: {}, assigned: {}, importedAt: {}, renamed: {} };
describe("recuperação histórica das datas CSV", () => {
  it("consolida todos os cartões sem duplicar o CSV legado do principal", () => {
    const purchase = { id: "p", date: "2026-11-04", description: "A", amount: 100 };
    const h = { ...history, purchases: { "2026-12": [purchase], "card|2026-12": [purchase], "other|2026-12": [{ ...purchase, amount: 200 }] } };
    const bucket = csvInvoiceBuckets(h, ["card", "other"])[0];
    assert.equal(bucket?.purchases.reduce((sum, p) => sum + p.amount, 0), 300);
    assert.equal(bucket?.purchases.length, 2);
  });
  it("inclui CSV legado quando não há bucket separado do primeiro cartão", () => {
    const purchase = { id: "p", date: "2026-11-04", description: "A", amount: 100 };
    const h = { ...history, purchases: { "2026-12": [purchase], "other|2026-12": [{ ...purchase, amount: 200 }] } };
    assert.equal(csvInvoiceBuckets(h, ["card", "other"])[0]?.purchases.reduce((sum, p) => sum + p.amount, 0), 300);
  });
  it("recupera data do identificador preservando data de criação, valor, categoria e mês da fatura", () => {
    const next = recoverCsvDates([entry], history, "card")[0];
    assert.deepEqual(next, { ...entry, purchaseDate: "2026-11-04" });
  });
  it("data confirmada no CSV prevalece sobre data antiga do identificador e remove hora inexistente", () => {
    const h = { ...history, purchases: { "card|2026-12": [{ id: "2026-11-04|loja|100.00|1", date: "2026-11-05", description: "Loja", amount: 100 }] } };
    const next = recoverCsvDates([{ ...entry, purchaseDate: "2026-11-04", purchaseTime: "21:45" }], h, "card")[0];
    assert.equal(next?.purchaseDate, "2026-11-05");
    assert.equal(next?.purchaseTime, undefined);
    assert.equal(next?.createdAt, "2026-11-26T21:45:00Z");
  });
  it("preserva hora original do banco inclusive meia-noite", () => {
    const h = { ...history, purchases: { "card|2026-12": [{ id: "2026-11-04|loja|100.00|1", date: "2026-11-04", time: "00:00", description: "Loja", amount: 100 }] } };
    assert.equal(recoverCsvDates([entry], h, "card")[0]?.purchaseTime, "00:00");
  });
  it("não modifica lançamentos manuais e é idempotente", () => {
    const manual = { ...entry, groupId: "manual" };
    const unchanged = [manual];
    assert.equal(recoverCsvDates(unchanged, history, "card"), unchanged);
    const recovered = recoverCsvDates([entry], history, "card");
    assert.equal(recoverCsvDates(recovered, history, "card"), recovered);
  });
  it("importações legadas não aparecem em outro cartão", () => {
    const h = { ...history, purchases: { "2026-12": [{ id: "p", date: "2026-11-04", description: "A", amount: 100 }] } };
    assert.equal(csvBucket(h, "card", "2026-12", "card").purchases.length, 1);
    assert.equal(csvBucket(h, "other", "2026-12", "card").purchases.length, 0);
  });
  it("recupera todos os meses de uma só vez mesmo sem CSV armazenado", () => {
    const older = { ...entry, id: "old", month: "2026-10", groupId: "csv:card|2026-09-10|loja|100.00|1" };
    assert.deepEqual(recoverCsvDates([entry, older], history, "card").map((e) => e.purchaseDate), ["2026-11-04", "2026-09-10"]);
  });
});