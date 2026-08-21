import { createServerFn } from "@tanstack/react-start";
import { useSession, getRequest } from "@tanstack/react-start/server";
import { createHash, timingSafeEqual } from "node:crypto";

type GateSession = { unlocked?: boolean };

function sessionConfig() {
  return {
    password: process.env["SESSION_SECRET"]!,
    name: "ora-gate",
    // sem maxAge: cookie de sessão -> pede o PIN a cada nova abertura do link
    // sameSite "none" + secure: necessário para funcionar dentro do iframe da preview
    cookie: { httpOnly: true, secure: true, sameSite: "none" as const, path: "/" },
  };
}

function pinMatches(input: string, expected: string): boolean {
  const a = createHash("sha256").update(input, "utf8").digest();
  const b = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(a, b);
}

// A preview do Lovable roda dentro de um iframe, onde o cookie de sessão é
// bloqueado pelo navegador. Nesses ambientes o PIN é dispensado.
function isPreviewEnv(): boolean {
  try {
    const host = new URL(getRequest().url).hostname;
    return (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host.endsWith(".localhost") ||
      host.includes("id-preview--") ||
      host.includes("-dev.lovable.app") ||
      host.includes("lovableproject.com")
    );
  } catch {
    return false;
  }
}

export const getGateStatus = createServerFn({ method: "GET" }).handler(async () => {
  if (isPreviewEnv()) return { unlocked: true };
  const session = await useSession<GateSession>(sessionConfig());
  return { unlocked: session.data.unlocked === true };
});

export const unlockSite = createServerFn({ method: "POST" })
  .inputValidator((data: { pin: string }) => ({ pin: String(data.pin ?? "") }))
  .handler(async ({ data }) => {
    const expected = process.env["SITE_PIN"];
    if (!expected) throw new Error("SITE_PIN não configurado");
    if (!pinMatches(data.pin, expected)) return { ok: false as const };
    const session = await useSession<GateSession>(sessionConfig());
    await session.update({ unlocked: true });
    return { ok: true as const };
  });

export const lockSite = createServerFn({ method: "POST" }).handler(async () => {
  const session = await useSession<GateSession>(sessionConfig());
  await session.clear();
  return { ok: true as const };
});