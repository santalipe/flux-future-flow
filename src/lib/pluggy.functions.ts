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
