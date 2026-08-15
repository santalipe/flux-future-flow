import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Lock } from "lucide-react";

import { unlockSite } from "@/lib/gate.functions";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";

export const Route = createFileRoute("/unlock")({
  head: () => ({
    meta: [
      { title: "Acesso protegido — Ora" },
      { name: "description", content: "Digite seu PIN para acessar o planejamento financeiro." },
      { property: "og:title", content: "Acesso protegido — Ora" },
      { property: "og:description", content: "Área privada protegida por PIN." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: UnlockPage,
});

function UnlockPage() {
  const router = useRouter();
  const unlock = useServerFn(unlockSite);
  const [pin, setPin] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(value: string) {
    setBusy(true);
    setError(false);
    try {
      const res = await unlock({ data: { pin: value } });
      if (res.ok) {
        await router.invalidate();
        await router.navigate({ to: "/", replace: true });
        return;
      }
      setError(true);
      setPin("");
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-dvh bg-background grid place-items-center px-6">
      <div className="w-full max-w-xs text-center space-y-6">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border bg-card shadow-card">
          <Lock className="h-6 w-6 text-muted-foreground" />
        </div>
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight">Acesso protegido</h1>
          <p className="text-sm text-muted-foreground">Digite o PIN para continuar.</p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (pin.length === 6) void submit(pin);
          }}
          className="space-y-4"
        >
          <div className="flex justify-center">
            <InputOTP
              maxLength={6}
              value={pin}
              onChange={(v) => {
                setPin(v);
                setError(false);
                if (v.length === 6) void submit(v);
              }}
              disabled={busy}
              inputMode="numeric"
              autoFocus
            >
              <InputOTPGroup>
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <InputOTPSlot key={i} index={i} className="h-12 w-10 text-lg font-semibold" />
                ))}
              </InputOTPGroup>
            </InputOTP>
          </div>
          {error && <p className="text-sm text-destructive">PIN incorreto. Tente novamente.</p>}
          <button
            type="submit"
            disabled={busy || pin.length !== 6}
            className="press w-full rounded-xl bg-primary py-3 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {busy ? "Verificando…" : "Entrar"}
          </button>
        </form>
      </div>
    </div>
  );
}