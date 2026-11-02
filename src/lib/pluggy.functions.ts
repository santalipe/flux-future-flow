import { createServerFn } from "@tanstack/react-start";

/** Emite um connect token da Pluggy (válido por 30 min) para abrir o widget. */
export const createPluggyConnectToken = createServerFn({ method: "POST" }).handler(async () => {
  const clientId = process.env["PLUGGY_CLIENT_ID"];
  const clientSecret = process.env["PLUGGY_CLIENT_SECRET"];
  if (!clientId || !clientSecret) return { token: null, error: "Credenciais ausentes" };
  try {
    const auth = await fetch("https://api.pluggy.ai/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId, clientSecret }),
    });
    if (!auth.ok) {
      console.error("Pluggy auth failed", auth.status);
      return { token: null, error: "Falha ao autenticar" };
    }
    const { apiKey } = (await auth.json()) as { apiKey: string };
    const res = await fetch("https://api.pluggy.ai/connect_token", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-API-KEY": apiKey },
      body: JSON.stringify({ options: { avoidDuplicates: true } }),
    });
    if (!res.ok) {
      console.error("Pluggy connect_token failed", res.status);
      return { token: null, error: "Falha ao gerar acesso" };
    }
    const { accessToken } = (await res.json()) as { accessToken: string };
    return { token: accessToken, error: null };
  } catch (e) {
    console.error("Pluggy error", e);
    return { token: null, error: "Serviço indisponível" };
  }
});

export type PluggyPurchase = {
  id: string;
  description: string;
  merchant: string | null;
  date: string; // ISO
  amount: number; // positivo = compra
  month: string; // "YYYY-MM" da fatura
  installment: string | null;
};

/** Lista as compras do cartão de crédito conectado (últimos ~4 meses). */
export const listPluggyPurchases = createServerFn({ method: "POST" })
  .inputValidator((d: { itemId?: string | null }) => ({
    itemId: typeof d?.itemId === "string" && /^[0-9a-f-]{36}$/i.test(d.itemId) ? d.itemId : null,
  }))
  .handler(async ({ data }) => {
    const clientId = process.env["PLUGGY_CLIENT_ID"];
    const clientSecret = process.env["PLUGGY_CLIENT_SECRET"];
    const itemId = data.itemId ?? process.env["PLUGGY_ITEM_ID"] ?? null;
    if (!clientId || !clientSecret || !itemId) return { items: [] as PluggyPurchase[], error: "not_connected" };
    try {
      const auth = await fetch("https://api.pluggy.ai/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId, clientSecret }),
      });
      if (!auth.ok) return { items: [], error: "auth" };
      const { apiKey } = (await auth.json()) as { apiKey: string };
      const h = { "X-API-KEY": apiKey };
      const accRes = await fetch(`https://api.pluggy.ai/accounts?itemId=${itemId}&type=CREDIT`, { headers: h });
      if (!accRes.ok) return { items: [], error: "not_connected" };
      const accs = (await accRes.json()) as { results: { id: string }[] };
      const acc = accs.results?.[0];
      if (!acc) return { items: [], error: "no_card" };

      const billMonth = new Map<string, string>();
      const billsRes = await fetch(`https://api.pluggy.ai/bills?accountId=${acc.id}`, { headers: h });
      if (billsRes.ok) {
        const bills = (await billsRes.json()) as { results: { id: string; dueDate: string }[] };
        for (const b of bills.results ?? []) billMonth.set(b.id, b.dueDate.slice(0, 7));
      }
      const from = new Date(Date.now() - 120 * 864e5).toISOString();
      const items: PluggyPurchase[] = [];
      let query: string | null = `?accountId=${acc.id}`;
      for (let page = 0; page < 4 && query; page++) {
        const r = await fetch(`https://api.pluggy.ai/v2/transactions${query}`, { headers: h });
        if (!r.ok) {
          console.error("Pluggy transactions failed", r.status);
          break;
        }
        const j = (await r.json()) as {
          next?: string | null;
          results: {
            id: string; description: string; amount: number; date: string;
            merchant?: { name?: string; businessName?: string } | null;
            creditCardMetadata?: {
              billId?: string; billForecastDate?: string;
              installmentNumber?: number; totalInstallments?: number;
            } | null;
          }[];
        };
        let reachedOld = false;
        for (const t of j.results ?? []) {
          if (t.date < from) { reachedOld = true; continue; }
          if (t.amount <= 0) continue; // ignora pagamentos/estornos
          const md = t.creditCardMetadata;
          items.push({
            id: t.id,
            description: t.description,
            merchant: t.merchant?.businessName ?? t.merchant?.name ?? null,
            date: t.date,
            amount: Math.round(t.amount * 100) / 100,
            month: (md?.billId && billMonth.get(md.billId)) || md?.billForecastDate?.slice(0, 7) || t.date.slice(0, 7),
            installment: md?.totalInstallments && md.totalInstallments > 1
              ? `${md.installmentNumber ?? 1}/${md.totalInstallments}` : null,
          });
        }
        if (reachedOld) break;
        query = j.next ? (j.next.startsWith("?") ? j.next : `?${j.next.split("?")[1] ?? ""}`) : null;
      }
      items.sort((a, b) => b.date.localeCompare(a.date));
      return { items, error: null };
    } catch (e) {
      console.error("Pluggy purchases error", e);
      return { items: [], error: "unavailable" };
    }
  });
