import { describe, expect, it } from "bun:test";
import { mergePurchases, parseInvoiceCsv } from "./csv-import";

const csv = `date,title,amount
2026-10-15,Uber,25.00
2026-10-15,Uber,25.00
2026-10-16,Pagamento recebido,-1500.00`;

describe("csv import", () => {
  it("keeps two equal purchases on the same day", () => {
    expect(parseInvoiceCsv(csv)).toHaveLength(2);
  });
  it("ignores payments (negative values)", () => {
    expect(parseInvoiceCsv(csv).some((p) => p.description.startsWith("Pagamento"))).toBe(false);
  });
  it("re-importing the same file adds nothing", () => {
    const first = parseInvoiceCsv(csv);
    expect(mergePurchases(first, parseInvoiceCsv(csv)).added).toBe(0);
  });
  it("adds only the new occurrence", () => {
    const first = parseInvoiceCsv(csv);
    const more = parseInvoiceCsv(csv + "\n2026-10-15,Uber,25.00");
    expect(mergePurchases(first, more).added).toBe(1);
  });
  it("reads Portuguese headers with ; and comma decimals", () => {
    const p = parseInvoiceCsv("data;título;valor\n15/10/2026;Café;1.234,50");
    expect(p[0]).toMatchObject({ date: "2026-10-15", amount: 1234.5 });
  });
});
