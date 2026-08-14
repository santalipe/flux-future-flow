import { useState } from "react";
import { Check, Cloud, CloudOff, Copy, Link2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useFinance } from "@/lib/finance/store";

export function SyncCard() {
  const { shareUrl, syncStatus, refreshFromCloud } = useFinance();
  const [copied, setCopied] = useState(false);

  const label =
    syncStatus === "saving"
      ? "Salvando na nuvem…"
      : syncStatus === "loading"
        ? "Sincronizando…"
        : syncStatus === "error"
          ? "Sem conexão com a nuvem"
          : "Tudo salvo na nuvem";

  const copy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success("Link copiado");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Não foi possível copiar o link");
    }
  };

  return (
    <div className="rounded-3xl border border-border bg-card p-5 shadow-soft">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          {syncStatus === "error" ? (
            <CloudOff className="h-4 w-4 text-destructive shrink-0" />
          ) : (
            <Cloud className="h-4 w-4 text-muted-foreground shrink-0" />
          )}
          <span className="text-sm text-muted-foreground truncate">{label}</span>
        </div>
        <button
          onClick={refreshFromCloud}
          className="h-8 w-8 rounded-full grid place-items-center text-muted-foreground hover:bg-accent transition-colors"
          aria-label="Atualizar da nuvem"
        >
          <RefreshCw className={`h-4 w-4 ${syncStatus === "loading" ? "animate-spin" : ""}`} />
        </button>
      </div>

      <div className="mt-4 flex items-center gap-2 rounded-2xl bg-muted/60 px-3 py-2">
        <Link2 className="h-4 w-4 text-muted-foreground shrink-0" />
        <span className="text-xs font-mono truncate text-foreground/80">{shareUrl || "…"}</span>
      </div>

      <button
        onClick={copy}
        className="mt-3 w-full h-11 rounded-2xl bg-foreground text-background text-sm font-medium inline-flex items-center justify-center gap-2"
      >
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        {copied ? "Link copiado" : "Copiar meu link"}
      </button>

      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        Abra esse link em qualquer aparelho ou navegador para ver e editar os mesmos dados. Tudo é
        salvo automaticamente. Quem tiver o link pode alterar os dados — compartilhe só com quem
        você confia.
      </p>
    </div>
  );
}
