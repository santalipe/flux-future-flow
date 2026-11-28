import type { CardEntry } from "./types";
import type { CsvPurchase } from "./csv-import";

export type CsvHistory = {
  purchases: Record<string, CsvPurchase[]>;
  importedAt: Record<string, string>;
  assigned: Record<string, string | { name: string; group: string }>;
  renamed: Record<string, string>;
};

export function readCsvHistory(): CsvHistory {
  const read = <T,>(key: string, fallback: T): T => {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) as T : fallback;
    } catch { return fallback; }
  };
  return {
    purchases: read("ora.csvPurchases", {}),
    importedAt: read("ora.csvImportedAt", {}),
    assigned: read("ora.purchasesAssigned", {}),
    renamed: read("ora.purchasesRenamed", {}),
  };
}

export function csvBucket(history: CsvHistory, cardId: string, month: string, firstCardId: string) {
  const bucket = `${cardId}|${month}`;
  const legacy = cardId === firstCardId && !history.purchases[bucket];
  return {
    purchases: history.purchases[bucket] ?? (legacy ? history.purchases[month] : undefined) ?? [],
    importedAt: history.importedAt[bucket] ?? (legacy ? history.importedAt[month] : undefined),
  };
}

/** Consolidate cards without counting the primary card's legacy bucket twice. */
export function csvInvoiceBuckets(history: CsvHistory, cardIds: string[]) {
  const firstCardId = cardIds[0];
  if (!firstCardId) return [];
  const months = new Set(Object.keys(history.purchases).map((key) => key.split("|").at(-1) ?? "").filter((key) => /^\d{4}-\d{2}$/.test(key)));
  return [...months].sort().map((month) => {
    const buckets = cardIds.map((id) => csvBucket(history, id, month, firstCardId));
    const stamps = buckets.flatMap((bucket) => bucket.importedAt ? [bucket.importedAt] : []).sort();
    return { month, purchases: buckets.flatMap((bucket) => bucket.purchases), ...(stamps[0] ? { importedAt: stamps[0] } : {}) };
  });
}

/** Metadata-only recovery; creation time and every financial field remain unchanged. */
export function recoverCsvDates(entries: CardEntry[], history: CsvHistory, firstCardId: string): CardEntry[] {
  const sources = new Map<string, CsvPurchase>();
  for (const [bucket, purchases] of Object.entries(history.purchases)) {
    const separator = bucket.lastIndexOf("|");
    const cardId = separator === -1 ? firstCardId : bucket.slice(0, separator);
    const month = separator === -1 ? bucket : bucket.slice(separator + 1);
    for (const purchase of purchases) {
      const key = separator === -1 ? purchase.id : `${cardId}|${purchase.id}`;
      const assignment = history.assigned[key];
      sources.set(`csv:${cardId}|${purchase.id}`, purchase);
      if (separator === -1) sources.set(`csv:${purchase.id}`, purchase);
      if (assignment && typeof assignment !== "string") sources.set(assignment.group, purchase);
      // Old assignments saved only the category name: accept an unambiguous match.
      if (typeof assignment === "string") {
        const matches = entries.filter((entry) => entry.cardId === cardId && entry.month === month &&
          entry.status === "usado" && entry.amount === purchase.amount &&
          (entry.description === purchase.description || entry.description === history.renamed[key]));
        if (matches.length === 1 && matches[0]) sources.set(`entry:${matches[0].id}`, purchase);
      }
    }
  }
  let changed = false;
  const recovered = entries.map((entry) => {
    const source = sources.get(entry.groupId ?? "") ?? sources.get(`entry:${entry.id}`);
    const fallback = entry.groupId?.startsWith("csv:")
      ? entry.groupId.match(/(?:^csv:|\|)(\d{4}-\d{2}-\d{2})\|/)?.[1] : undefined;
    const date = source?.date ?? entry.purchaseDate ?? fallback;
    const time = source ? source.time : entry.purchaseTime;
    if (!date || (entry.purchaseDate === date && (entry.purchaseTime || undefined) === time)) return entry;
    changed = true;
    const { purchaseTime: _oldTime, ...rest } = entry;
    return { ...rest, purchaseDate: date, ...(time ? { purchaseTime: time } : {}) };
  });
  return changed ? recovered : entries;
}