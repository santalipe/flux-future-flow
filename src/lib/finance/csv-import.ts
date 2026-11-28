import type { CardEntry } from "./types";

/** Leitor de CSV de fatura (Nubank e similares): data, título, valor. */
export type CsvPurchase = { id: string; date: string; time?: string; description: string; amount: number };

const norm = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();

function splitLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q;
    } else if (ch === sep && !q) { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out.map((c) => c.trim());
}

function parseDate(s: string): string | null {
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return null;
}

function parseTime(s: string): string | undefined {
  const match = s.trim().match(/(?:^|[T\s])(\d{1,2}):(\d{2})(?::\d{2})?(?=$|[Z+\-\s])/);
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return undefined;
  return `${(match[1] ?? "").padStart(2, "0")}:${match[2]}`;
}

/** Keep the bank's wall-clock date/time, without timezone conversion or invented midnight. */
export function purchaseDateFields(purchase: CsvPurchase) {
  return { purchaseDate: purchase.date, ...(purchase.time ? { purchaseTime: purchase.time } : {}) };
}

export function cardEntryDateLabel(entry: CardEntry): string | null {
  const csv = entry.groupId?.startsWith("csv:");
  // Historical CSV IDs retain the original bank date even without explicit metadata.
  const originalDate = entry.purchaseDate ?? (csv ? entry.groupId?.match(/(?:^csv:|\|)(\d{4}-\d{2}-\d{2})\|/)?.[1] : undefined);
  if (originalDate) return `${originalDate.slice(8, 10)}/${originalDate.slice(5, 7)}${entry.purchaseTime ? ` ${entry.purchaseTime}` : ""}`;
  if (csv || !entry.createdAt) return null;
  return new Date(entry.createdAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(",", "");
}

export function parseAmount(s: string): number | null {
  let t = s.replace(/[R$\s]/g, "");
  if (!t) return null;
  if (t.includes(",") && t.includes(".")) {
    t = t.lastIndexOf(",") > t.lastIndexOf(".") ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  } else if (t.includes(",")) t = t.replace(",", ".");
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Linhas negativas de "Pagamento recebido" não entram na importação nem no total. */
export const isPaymentReceived = (description: string, amount: number) =>
  amount < 0 && (
    norm(description).includes("pagamento recebido")
    || norm(description).includes("pagamento efetuado")
    || norm(description).includes("pagamento de fatura")
    || norm(description).includes("pagamento fatura")
  );

/** Lê o texto do CSV. Traz estornos/créditos negativos; ignora zero e "Pagamento recebido". */
export function parseInvoiceCsv(text: string): CsvPurchase[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const sep = (lines[0].match(/;/g)?.length ?? 0) > (lines[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  const head = splitLine(lines[0], sep).map(norm);
  const find = (names: string[]) => head.findIndex((h) => names.includes(h));
  const di = find(["date", "data", "data e hora", "data/hora", "datetime", "data da compra"]);
  const hi = find(["time", "hora", "horario", "hora da compra"]);
  const ti = find(["title", "titulo", "descricao", "description", "estabelecimento", "lancamento", "historico"]);
  const ai = find(["amount", "valor", "value", "valor (r$)", "valor em r$"]);
  if (di < 0 || ti < 0 || ai < 0) throw new Error("Colunas data, título e valor não encontradas");
  const counts = new Map<string, number>();
  const out: CsvPurchase[] = [];
  for (const line of lines.slice(1)) {
    const cols = splitLine(line, sep);
    const date = parseDate(cols[di] ?? "");
    const time = parseTime(cols[hi] ?? "") ?? parseTime(cols[di] ?? "");
    const amount = parseAmount(cols[ai] ?? "");
    const description = (cols[ti] ?? "").trim();
    if (!date || amount == null || amount === 0 || !description) continue;
    if (isPaymentReceived(description, amount)) continue;
    const base = `${date}|${norm(description)}|${amount.toFixed(2)}`;
    const n = (counts.get(base) ?? 0) + 1;
    counts.set(base, n);
    out.push({ id: `${base}|${n}`, date, ...(time ? { time } : {}), description, amount });
  }
  return out;
}

/** Junta sem duplicar: mesma data+título+valor só entra se for uma ocorrência nova. */
export function mergePurchases(
  existing: CsvPurchase[], incoming: CsvPurchase[], maxShiftDays = 3,
  aliasOf?: (p: CsvPurchase) => string | undefined,
) {
  // Compara pelo conteúdo atual (data já ajustada + título original ou renomeado + valor),
  // assim uma data confirmada antes não volta a ser avisada.
  const names = (p: CsvPurchase) => {
    const a = aliasOf?.(p);
    return a ? [norm(p.description), norm(a)] : [norm(p.description)];
  };
  const pool = existing.map((p) => ({ p, taken: false }));
  const matchedExisting = new Set<string>();
  const candidates: CsvPurchase[] = [];
  const matched = new Map<string, CsvPurchase>();
  for (const inc of incoming) {
    const hit = pool.find((e) => !e.taken && e.p.date === inc.date &&
      e.p.amount.toFixed(2) === inc.amount.toFixed(2) && names(e.p).includes(norm(inc.description)));
    if (hit) { hit.taken = true; matchedExisting.add(hit.p.id); matched.set(hit.p.id, inc); } else candidates.push(inc);
  }
  // Compra antiga que sumiu do arquivo + nova com mesmo título/valor até N dias depois
  // = o banco só mudou a data. Mantém o id antigo (categoria/nome preservados).
  const orphans = existing.filter((p) => !matchedExisting.has(p.id));
  const day = (d: string) => Date.parse(`${d}T12:00:00Z`) / 86400000;
  const shifted: { from: CsvPurchase; to: CsvPurchase }[] = [];
  const used = new Set<string>();
  const added: CsvPurchase[] = [];
  for (const p of candidates) {
    const o = orphans.find(
      (x) => !used.has(x.id) && names(x).includes(norm(p.description)) &&
        x.amount.toFixed(2) === p.amount.toFixed(2) &&
        Math.abs(day(p.date) - day(x.date)) <= maxShiftDays,
    );
    if (o) { used.add(o.id); shifted.push({ from: o, to: p }); } else added.push(p);
  }
  const moved = new Map(shifted.map((s) => [s.from.id, s.to]));
  const merged = [...existing.map((p) => {
    const incoming = moved.get(p.id) ?? matched.get(p.id);
    if (!incoming) return p;
    const { time: _oldTime, ...rest } = p;
    return { ...rest, date: incoming.date, ...(incoming.time ? { time: incoming.time } : {}) };
  }), ...added];
  return { merged, added, shifted, kept: incoming.length - added.length - shifted.length };
}

/**
 * Total da fatura importada: todas as compras do arquivo, inclusive as
 * dispensadas. É a base de comparação com o "já usado" lançado manualmente.
 */
export function invoiceTotal(purchases: CsvPurchase[]): number {
  return purchases.reduce((s, p) => s + p.amount, 0);
}

/** Categorização tem prioridade: limpar desconsideradas nunca remove compras associadas. */
export function purchaseGroups(
  purchases: CsvPurchase[],
  isAssigned: (purchase: CsvPurchase) => boolean,
  isDismissed: (purchase: CsvPurchase) => boolean,
) {
  const done = purchases.filter(isAssigned);
  const pending = purchases.filter((p) => !isAssigned(p) && !isDismissed(p));
  const ignored = purchases.filter((p) => !isAssigned(p) && isDismissed(p));
  return {
    done, pending, ignored,
    pendingTotal: invoiceTotal(pending),
    ignoredTotal: invoiceTotal(ignored),
    withoutIgnored: purchases.filter((p) => isAssigned(p) || !isDismissed(p)),
  };
}


/** Soma bruta de todas as linhas de valor do arquivo (inclui estornos/créditos). */
export function csvFileTotal(text: string): number {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return 0;
  const sep = (lines[0].match(/;/g)?.length ?? 0) > (lines[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  const head = splitLine(lines[0], sep).map(norm);
  const ai = head.findIndex((h) => ["amount", "valor", "value", "valor (r$)", "valor em r$"].includes(h));
  const ti = head.findIndex((h) => ["title", "titulo", "descricao", "description", "estabelecimento", "lancamento", "historico"].includes(h));
  if (ai < 0) return 0;
  let cents = 0;
  for (const line of lines.slice(1)) {
    const cols = splitLine(line, sep);
    const n = parseAmount(cols[ai] ?? "");
    if (n != null && ti >= 0 && isPaymentReceived(cols[ti] ?? "", n)) continue;
    if (n != null) cents += Math.round(n * 100);
  }
  return cents / 100;
}
