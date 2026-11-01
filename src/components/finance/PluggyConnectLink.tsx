import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CreditCard, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { createPluggyConnectToken } from "@/lib/pluggy.functions";

const SCRIPT_URL = "https://cdn.pluggy.ai/pluggy-connect/latest/pluggy-connect.js";
export const PLUGGY_ITEM_KEY = "ora.pluggyItemId";

type PluggyWidget = { init: () => void };
type PluggyCtor = new (opts: {
  connectToken: string;
  includeSandbox?: boolean;
  onSuccess?: (d: { item: { id: string } }) => void;
  onError?: (e: unknown) => void;
}) => PluggyWidget;

function loadScript(): Promise<PluggyCtor> {
  const w = window as unknown as { PluggyConnect?: PluggyCtor };
  if (w.PluggyConnect) return Promise.resolve(w.PluggyConnect);
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SCRIPT_URL;
    s.async = true;
    s.onload = () => (w.PluggyConnect ? resolve(w.PluggyConnect) : reject(new Error("widget")));
    s.onerror = () => reject(new Error("script"));
    document.head.appendChild(s);
  });
}

/** Link discreto para conectar o cartão via Open Finance (Pluggy). */
export function PluggyConnectLink() {
  const getToken = useServerFn(createPluggyConnectToken);
  const [busy, setBusy] = useState(false);

  const open = async () => {
    setBusy(true);
    try {
      const [{ token, error }, Ctor] = await Promise.all([getToken(), loadScript()]);
      if (!token) throw new Error(error ?? "token");
      new Ctor({
        connectToken: token,
        onSuccess: ({ item }) => {
          localStorage.setItem(PLUGGY_ITEM_KEY, item.id);
          toast.success("Cartão conectado");
        },
        onError: () => toast.error("Não foi possível conectar"),
      }).init();
    } catch {
      toast.error("Não foi possível abrir a conexão");
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={open}
      disabled={busy}
      className="press mx-auto mt-2 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium text-muted-foreground/70 hover:text-foreground disabled:opacity-50"
    >
      {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <CreditCard className="h-3 w-3" />}
      Conectar cartão (Open Finance)
    </button>
  );
}
