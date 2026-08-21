import { createServerFn } from "@tanstack/react-start";
import { createHash, timingSafeEqual } from "node:crypto";

function pinMatches(input: string, expected: string): boolean {
  const a = createHash("sha256").update(input, "utf8").digest();
  const b = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(a, b);
}

/**
 * Confere o PIN no servidor. Nada é persistido: o desbloqueio vive apenas na
 * memória da aba, então o PIN é pedido a cada abertura/recarga do link.
 */
export const unlockSite = createServerFn({ method: "POST" })
  .inputValidator((data: { pin: string }) => ({ pin: String(data.pin ?? "") }))
  .handler(async ({ data }) => {
    const expected = process.env["SITE_PIN"];
    if (!expected) throw new Error("SITE_PIN não configurado");
    if (!pinMatches(data.pin, expected)) return { ok: false as const };
    return { ok: true as const };
  });
