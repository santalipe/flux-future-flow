import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseInvoiceCsv } from "./csv-import";
import { invoicePace } from "./invoice-pace";

const rows = (text: string) => parseInvoiceCsv(`date,title,amount\n${text}`);
describe("ritmo das compras importadas", () => {
  it("compara acumulados até o mesmo dia sem usar o total final anterior", () => {
    const pace = invoicePace(rows("2026-11-04,A,100\n2026-11-10,B,50"), rows("2026-10-04,A,200\n2026-10-20,B,900"), "2026-11-10");
    assert.equal(pace?.total, 150);
    assert.equal(pace?.priorTotal, 200);
    assert.equal(pace?.percent, -25);
  });
  it("CSV desatualizado limita a comparação à data da importação", () => {
    const pace = invoicePace(rows("2026-11-04,A,100"), rows("2026-10-04,A,100\n2026-10-12,B,200"), "2026-11-27", "2026-11-10T12:00:00Z");
    assert.equal(pace?.cutoff, 10);
    assert.equal(pace?.priorTotal, 100);
  });
  it("divide semanas em 1–7, 8–14, 15–21 e 22–fim com estornos", () => {
    const pace = invoicePace(rows("2026-11-07,A,100\n2026-11-08,B,200\n2026-11-15,C,300\n2026-11-22,D,400\n2026-11-23,Estorno,-50"), [], "2026-11-27");
    assert.deepEqual(pace?.weeks.map((w) => w.current), [100, 200, 300, 350]);
    assert.equal(pace?.total, 950);
  });
  it("meses de tamanhos diferentes não duplicam gastos no último dia", () => {
    const pace = invoicePace(rows("2026-03-31,A,100"), rows("2026-02-28,A,90"), "2026-03-31");
    assert.equal(pace?.priorTotal, 90);
    assert.equal(pace?.previousPoints.at(-1)?.value, 90);
    assert.equal(pace?.weeks[3]?.previous, 90);
  });
  it("meses sem comparação não inventam percentuais", () => {
    assert.equal(invoicePace(rows("2026-11-04,A,100"), [], "2026-11-27")?.percent, null);
    assert.equal(invoicePace([], [], "2026-11-27"), null);
  });
  it("usa o mês da compra e não o mês do pagamento da fatura", () => {
    const pace = invoicePace(rows("2026-11-04,A,100"), rows("2026-10-04,A,50"), "2026-11-27");
    assert.equal(pace?.period, "2026-11");
    assert.equal(pace?.priorPeriod, "2026-10");
  });
});