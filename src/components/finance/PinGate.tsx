import { useEffect, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Lock } from "lucide-react";

import { unlockSite } from "@/lib/gate.functions";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { isNightNow, type ThemeMode } from "@/lib/use-auto-theme";

/**
 * Trava de acesso por PIN. O desbloqueio fica só na memória desta aba,
 * então o PIN é exigido em toda nova abertura ou recarga do link.
 */
export function PinGate({ children }: { children: ReactNode }) {
  const [unlocked, setUnlocked] = useState(false);

  // Aplica o tema (auto/claro/escuro) já na tela de senha, antes do AppShell.
  useEffect(() => {
    const stored = localStorage.getItem("ora:theme-mode") as ThemeMode | null;
    const mode: ThemeMode =
      stored === "light" || stored === "dark" || stored === "auto" ? stored : "auto";
    const apply = () => {
      const dark = mode === "auto" ? isNightNow() : mode === "dark";
      document.documentElement.classList.toggle("dark", dark);
    };
    apply();
    if (mode !== "auto") return;
    const id = window.setInterval(apply, 60_000);
    return () => window.clearInterval(id);
  }, []);

  if (unlocked) return <>{children}</>;
  return <UnlockScreen onUnlocked={() => setUnlocked(true)} />;
}

export function UnlockScreen({ onUnlocked }: { onUnlocked: () => void }) {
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
        onUnlocked();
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
              type="tel"
              pattern="[0-9]*"
              autoFocus
            >
              <InputOTPGroup>
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <InputOTPSlot key={i} index={i} className="h-12 w-10 text-lg font-semibold" />
                ))}
              </InputOTPGroup>
            </InputOTP>
          </div>
          {error && <p className="text-xs text-expense">PIN incorreto. Tente novamente.</p>}
        </form>
      </div>
    </div>
  );
}
