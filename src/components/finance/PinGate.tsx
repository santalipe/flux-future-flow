import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Delete, Fingerprint, Lock, ScanFace } from "lucide-react";

import { unlockSite } from "@/lib/gate.functions";
import { isNightNow, type ThemeMode } from "@/lib/use-auto-theme";
import { cn } from "@/lib/utils";

const PIN_LENGTH = 6;
const BIO_CRED_KEY = "ora:bio-cred";
const BIO_PIN_KEY = "ora:bio-pin";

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

/** Desbloqueio biométrico (Face ID / Touch ID) via WebAuthn no próprio aparelho. */
function bufToB64(buf: ArrayBuffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buf)));
}
function b64ToBuf(v: string) {
  return Uint8Array.from(atob(v), (c) => c.charCodeAt(0));
}

export function UnlockScreen({ onUnlocked }: { onUnlocked: () => void }) {
  const unlock = useServerFn(unlockSite);
  const [pin, setPin] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);
  const [bioReady, setBioReady] = useState(false);
  const [canEnroll, setCanEnroll] = useState(false);
  const submitting = useRef(false);

  useEffect(() => {
    let alive = true;
    const supported =
      typeof window !== "undefined" && !!window.PublicKeyCredential && !!navigator.credentials;
    if (!supported) return;
    void window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable?.()
      .then((ok) => {
        if (!alive || !ok) return;
        const enrolled = !!localStorage.getItem(BIO_CRED_KEY) && !!localStorage.getItem(BIO_PIN_KEY);
        setBioReady(enrolled);
        setCanEnroll(!enrolled);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const submit = useCallback(
    async (value: string, opts?: { enroll?: boolean }) => {
      if (submitting.current) return;
      submitting.current = true;
      setBusy(true);
      setError(false);
      try {
        const res = await unlock({ data: { pin: value } });
        if (res.ok) {
          if (opts?.enroll) await enrollBiometric(value);
          onUnlocked();
          return;
        }
        setError(true);
        setShake(true);
        setPin("");
        window.setTimeout(() => setShake(false), 450);
      } catch {
        setError(true);
      } finally {
        setBusy(false);
        submitting.current = false;
      }
    },
    [onUnlocked, unlock],
  );

  async function enrollBiometric(value: string) {
    try {
      const cred = (await navigator.credentials.create({
        publicKey: {
          challenge: crypto.getRandomValues(new Uint8Array(32)),
          rp: { name: "Ora", id: window.location.hostname },
          user: {
            id: crypto.getRandomValues(new Uint8Array(16)),
            name: "ora",
            displayName: "Ora",
          },
          pubKeyCredParams: [
            { type: "public-key", alg: -7 },
            { type: "public-key", alg: -257 },
          ],
          authenticatorSelection: {
            authenticatorAttachment: "platform",
            userVerification: "required",
            residentKey: "preferred",
          },
          timeout: 60_000,
        },
      })) as PublicKeyCredential | null;
      if (!cred) return;
      localStorage.setItem(BIO_CRED_KEY, bufToB64(cred.rawId));
      localStorage.setItem(BIO_PIN_KEY, btoa(value));
    } catch {
      /* usuário cancelou */
    }
  }

  async function biometricUnlock() {
    const id = localStorage.getItem(BIO_CRED_KEY);
    const saved = localStorage.getItem(BIO_PIN_KEY);
    if (!id || !saved) return;
    setBusy(true);
    try {
      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge: crypto.getRandomValues(new Uint8Array(32)),
          allowCredentials: [{ type: "public-key", id: b64ToBuf(id) }],
          userVerification: "required",
          timeout: 60_000,
        },
      });
      if (!assertion) return;
      await submit(atob(saved));
    } catch {
      /* cancelado */
    } finally {
      setBusy(false);
    }
  }

  function push(digit: string) {
    if (busy || pin.length >= PIN_LENGTH) return;
    const next = pin + digit;
    setPin(next);
    setError(false);
    if (next.length === PIN_LENGTH) void submit(next, { enroll: canEnroll });
  }

  // Teclado físico continua funcionando.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) push(e.key);
      else if (e.key === "Backspace") setPin((p) => p.slice(0, -1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];

  return (
    <div className="relative flex min-h-dvh flex-col bg-background px-5 pb-[max(1.75rem,env(safe-area-inset-bottom))] pt-16">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(60%_60%_at_50%_0%,color-mix(in_oklab,var(--primary)_18%,transparent),transparent)]" />

      {/* Cabeçalho + pontos do PIN */}
      <div className="relative flex flex-1 flex-col items-center justify-center gap-8">
        <div className="flex flex-col items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-full bg-muted/60">
            <Lock className="h-5 w-5 text-muted-foreground" />
          </div>
          <div className="space-y-1 text-center">
            <h1 className="text-lg font-semibold tracking-tight">Acesso protegido</h1>
            <p className="text-xs text-muted-foreground">
              {error ? "PIN incorreto. Tente novamente." : "Digite seu PIN"}
            </p>
          </div>
        </div>

        <div className={cn("flex items-center gap-3.5", shake && "animate-[shake_0.4s_ease]")}>
          {Array.from({ length: PIN_LENGTH }).map((_, i) => (
            <span
              key={i}
              className={cn(
                "h-3 w-3 rounded-full transition-all duration-200",
                i < pin.length
                  ? cn("scale-110", error ? "bg-expense" : "bg-foreground")
                  : "bg-muted-foreground/25",
              )}
            />
          ))}
        </div>
      </div>

      {/* Teclado numérico: todos os dígitos em uma única linha, na base da tela */}
      <div className="relative w-full">
        <div className="mb-4 flex items-center justify-center gap-4">
          {bioReady && (
            <button
              type="button"
              onClick={() => void biometricUnlock()}
              disabled={busy}
              className="flex items-center gap-2 rounded-full border border-border/60 bg-card/60 px-4 py-2 text-xs font-medium text-muted-foreground transition-all active:scale-95 disabled:opacity-40"
            >
              <ScanFace className="h-4 w-4" />
              Face ID
            </button>
          )}
          <button
            type="button"
            onClick={() => setPin((p) => p.slice(0, -1))}
            disabled={busy || !pin}
            className="flex items-center gap-2 rounded-full border border-border/60 bg-card/60 px-4 py-2 text-xs font-medium text-muted-foreground transition-all active:scale-95 disabled:opacity-30"
          >
            <Delete className="h-4 w-4" />
            Apagar
          </button>
        </div>

        <div className="flex w-full items-center justify-between gap-[2px] rounded-2xl border border-border/50 bg-card/50 p-1.5 backdrop-blur-sm">
          {keys.map((k) => (
            <KeyButton key={k} onPress={() => push(k)} disabled={busy}>
              {k}
            </KeyButton>
          ))}
        </div>

        {canEnroll && (
          <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
            <Fingerprint className="h-3.5 w-3.5" />
            Face ID será ativado após este acesso
          </p>
        )}
      </div>
    </div>
  );
}

function KeyButton({
  children,
  onPress,
  disabled,
  ghost,
}: {
  children: ReactNode;
  onPress: () => void;
  disabled?: boolean;
  ghost?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onPress}
      disabled={disabled}
      className={cn(
        "mx-auto grid h-16 w-16 select-none place-items-center rounded-full text-2xl font-light",
        "transition-all duration-150 active:scale-95 disabled:opacity-40",
        ghost
          ? "text-muted-foreground active:bg-muted/60"
          : "bg-muted/50 text-foreground active:bg-muted",
      )}
    >
      {children}
    </button>
  );
}
