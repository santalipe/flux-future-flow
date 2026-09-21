import { useRef, useState } from "react";
import { Database, Download, Link2, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";

import { adoptWorkspaceId, workspaceUrl } from "@/lib/finance/cloud";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useFinance } from "@/lib/finance/store";
import { exportStateToXlsx, parseXlsxToState } from "@/lib/finance/xlsx";

/** Export/import de todos os dados em Excel, no mesmo template. */
export function DataMenu() {
  const { accounts, categories, transactions, cardEntries, scenarios, replaceState } = useFinance();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const snapshot = { accounts, categories, transactions, cardEntries, scenarios };

  const handleExport = () => {
    try {
      exportStateToXlsx(snapshot);
      toast.success("Excel exportado");
    } catch {
      toast.error("Não foi possível gerar o arquivo.");
    }
  };

  const handleFile = async (file: File) => {
    setBusy(true);
    try {
      const { state, counts } = await parseXlsxToState(file, snapshot);
      replaceState(state);
      toast.success(
        `Importado: ${counts.transactions} lançamentos, ${counts.accounts} contas, ${counts.cardEntries} faturas`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha ao importar o arquivo.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Dados: exportar ou importar Excel"
          title="Exportar / importar Excel"
          className="press flex h-9 w-9 items-center justify-center rounded-full border bg-card text-muted-foreground hover:text-foreground"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Database className="h-4 w-4" />}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel>Dados em Excel</DropdownMenuLabel>
          <DropdownMenuItem onSelect={handleExport}>
            <Download className="h-4 w-4" />
            Exportar tudo (.xlsx)
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => inputRef.current?.click()}>
            <Upload className="h-4 w-4" />
            Importar arquivo editado
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={(e) => {
              e.preventDefault();
              const input = window.prompt(
                "Cole aqui o link dos seus dados (ou só o código) para usar neste aparelho:",
                workspaceUrl(""),
              );
              if (input === null) return;
              const id = adoptWorkspaceId(input);
              if (!id) {
                toast.error("Link ou código inválido.");
                return;
              }
              window.location.replace(workspaceUrl(id));
            }}
          >
            <Link2 className="h-4 w-4" />
            Usar dados de outro link
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <div className="px-2 py-1.5 text-[11px] leading-snug text-muted-foreground">
            O import substitui os dados usando o mesmo modelo do export. Linhas sem ID entram como
            novos registros.
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.xls"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleFile(file);
        }}
      />
    </>
  );
}
