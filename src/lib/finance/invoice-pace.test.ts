import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseInvoiceCsv } from "./csv-import";
import { invoicePace, invoicePaceMonths, type PaceInvoice } from "./invoice-pace";

const invoice = (month: string, text: string, importedAt?: string): PaceInvoice => ({ month, purchases: parseInvoiceCsv(`date,title,amount\n${text}`), ...(importedAt ? { importedAt } : {}) });
describe("ritmo consolidado das compras importadas", () => {
  it("compara acumulados no mesmo dia com a média de TODAS as faturas anteriores com valor", () => {
    const pace = invoicePace([
      invoice("2026-10", "2026-09-04,A,100\n2026-09-20,B,900"),
      invoice("2026-11", "2026-10-04,A,300\n2026-10-20,B,900"),
      invoice("2026-12", "2026-11-04,A,100\n2026-11-10,B,50"),
      invoice("2027-01", "2026-12-04,A,9999"),
    ], "2026-12", "2026-11-10");
    assert.equal(pace.total, 150);
    assert.equal(pace.benchmarkTotal, 200);
    assert.equal(pace.benchmarkCount, 2);
    assert.equal((pace.total - pace.benchmarkTotal) / pace.benchmarkTotal * 100, -25);
    assert.equal(pace.benchmarkPoints.at(-1)?.value, 1100);
  });
  it("ignora faturas anteriores vazias ou de valor líquido zero", () => {
    const pace = invoicePace([
      invoice("2026-09", ""), invoice("2026-10", "2026-09-04,A,100\n2026-09-04,Estorno,-100"),
      invoice("2026-11", "2026-10-04,A,200"), invoice("2026-12", "2026-11-04,A,100"),
    ], "2026-12", "2026-11-10");
    assert.equal(pace.benchmarkCount, 1);
    assert.equal(pace.benchmarkTotal, 200);
  });
  it("CSV desatualizado limita a comparação à data da importação", () => {
    const pace = invoicePace([
      invoice("2026-12", "2026-11-04,A,100", "2026-11-10T12:00:00Z"),
      invoice("2026-11", "2026-10-04,A,100\n2026-10-12,B,200"),
    ], "2026-12", "2026-11-27");
    assert.equal(pace.cutoff, 10);
    assert.equal(pace.benchmarkTotal, 100);
  });
  it("divide semanas em 1–7, 8–14, 15–21 e 22–fim com estornos", () => {
    const pace = invoicePace([invoice("2026-12", "2026-11-07,A,100\n2026-11-08,B,200\n2026-11-15,C,300\n2026-11-22,D,400\n2026-11-23,Estorno,-50")], "2026-12", "2026-11-27");
    assert.deepEqual(pace.weeks.map((w) => w.current), [100, 200, 300, 350]);
    assert.equal(pace.total, 950);
  });
  it("média semanal é calculada no mesmo intervalo em cada fatura", () => {
    const pace = invoicePace([invoice("2026-10", "2026-09-08,A,100"), invoice("2026-11", "2026-10-08,A,300"), invoice("2026-12", "2026-11-08,A,150")], "2026-12", "2026-11-27");
    assert.equal(pace.weeks[1]?.benchmark, 200);
    assert.equal(pace.weeks[1]?.current, 150);
  });
  it("meses de tamanhos diferentes não duplicam gastos no último dia", () => {
    const pace = invoicePace([invoice("2026-04", "2026-03-31,A,100"), invoice("2026-03", "2026-02-28,A,90")], "2026-04", "2026-03-31");
    assert.equal(pace.benchmarkTotal, 90);
    assert.equal(pace.benchmarkPoints.at(-1)?.value, 90);
    assert.equal(pace.weeks[3]?.benchmark, 90);
  });
  it("janeiro com CSV é analisável mesmo quando hoje é novembro", () => {
    const pace = invoicePace([invoice("2026-12", "2026-11-04,A,100"), invoice("2027-01", "2026-12-08,A,200")], "2027-01", "2026-11-28");
    assert.equal(pace.period, "2026-12");
    assert.equal(pace.cutoff, 8);
    assert.equal(pace.total, 200);
    assert.equal(pace.benchmarkTotal, 100);
  });
  it("fatura futura sem CSV mantém benchmark sem inventar gastos ou variação", () => {
    const pace = invoicePace([invoice("2026-12", "2026-11-04,A,100")], "2027-01", "2026-11-28");
    assert.equal(pace.hasCurrent, false);
    assert.deepEqual(pace.currentPoints, []);
    assert.equal(pace.benchmarkTotal, 100);
    assert.equal(pace.benchmarkCount, 1);
  });
  it("oferece novembro, dezembro e janeiro no mês atual de novembro", () => {
    assert.deepEqual(invoicePaceMonths("2026-11-28"), ["2026-11", "2026-12", "2027-01"]);
  });
  it("sem histórico não inventa benchmark", () => {
    const pace = invoicePace([], "2026-12", "2026-11-28");
    assert.equal(pace.benchmarkCount, 0);
    assert.equal(pace.total, 0);
  });
});
