import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { invoiceTotal, mergePurchases, parseInvoiceCsv } from "./csv-import";

const csv = `date,title,amount
2026-10-15,Uber,25.00
2026-10-15,Uber,25.00
2026-10-16,Pagamento recebido,-1500.00`;

describe("csv import", () => {
  it("keeps two equal purchases on the same day", () => {
    assert.equal(parseInvoiceCsv(csv).length, 2);
  });
  it("ignores payments (negative values)", () => {
    assert.equal(parseInvoiceCsv(csv).some((p) => p.description.startsWith("Pagamento")), false);
  });
  it("re-importing the same file adds nothing", () => {
    const first = parseInvoiceCsv(csv);
    assert.equal(mergePurchases(first, parseInvoiceCsv(csv)).added, 0);
  });
  it("adds only the new occurrence", () => {
    const first = parseInvoiceCsv(csv);
    const more = parseInvoiceCsv(csv + "\n2026-10-15,Uber,25.00");
    assert.equal(mergePurchases(first, more).added, 1);
  });
  it("reads Portuguese headers with ; and comma decimals", () => {
    const p = parseInvoiceCsv("data;título;valor\n15/10/2026;Café;1.234,50");
    assert.equal(p[0].date, "2026-10-15");
    assert.equal(p[0].amount, 1234.5);
  });
});
