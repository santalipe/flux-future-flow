import { useState } from "react";
import { ArrowLeftRight, ArrowRight, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useFinance } from "@/lib/finance/store";
import { useBrl } from "@/lib/finance/money";
import type { Transaction } from "@/lib/finance/types";
import { TransactionSheet } from "./TransactionSheet";
import { toast } from "sonner";
import { LongPressText } from "@/components/finance/LongPressText";

export function TransfersButton() {
  const state = useFinance();
  const brl = useBrl();
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<Transaction | null>(null);
  const [adding, setAdding] = useState(false);
  const [remove, setRemove] = useState<Transaction | null>(null);
  const [account, setAccount] = useState("all");
  const rows = state.transactions.filter((t) => t.type === "transferencia" && (account === "all" || t.accountId === account || t.toAccountId === account))
    .sort((a,b) => b.date.localeCompare(a.date));
  const accountName = (id?: string) => state.accounts.find(a => a.id === id)?.name ?? "Conta removida";
  const total = rows.filter(t => t.done).reduce((sum,t) => sum+t.amount,0);
  return <>
    <Button variant="ghost" size="icon" aria-label="Histórico de transferências" title="Histórico de transferências" className="press size-7 rounded-full border border-current/20 opacity-70 hover:opacity-100" onClick={(e) => {e.stopPropagation();setOpen(true);}}><ArrowLeftRight className="size-3.5" /></Button>
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side="bottom" className="max-h-[88dvh] overflow-y-auto rounded-t-3xl">
        <SheetHeader><SheetTitle>Transferências</SheetTitle></SheetHeader>
        <div className="my-4 flex items-center justify-between gap-3">
          <div><p className="text-[11px] text-muted-foreground">Total transferido</p><p className="text-lg font-semibold tabular-nums">{brl(total)}</p></div>
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}><Plus className="size-3.5" />Transferir</Button>
        </div>
        <select aria-label="Filtrar transferências por conta" className="mb-3 h-10 w-full rounded-lg border bg-background px-3 text-sm" value={account} onChange={e => setAccount(e.target.value)}><option value="all">Todas as contas</option>{state.accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select>
        {!rows.length && <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma transferência.</p>}
        <ul>{rows.map(t => <li key={t.id} className="flex min-h-10 items-center gap-2 py-2">
          <Button variant="ghost" className="h-auto min-w-0 flex-1 justify-start p-0 text-left" onClick={() => setEdit(t)}>
            <span className="min-w-0 flex-1"><span className="flex items-center gap-1.5 text-xs font-medium"><LongPressText text={accountName(t.accountId)} className="min-w-0 flex-1" /><ArrowRight className="size-3 shrink-0 text-muted-foreground"/><LongPressText text={accountName(t.toAccountId)} className="min-w-0 flex-1" /></span><LongPressText text={`${t.date.split('-').reverse().join('/')}${t.createdAt ? ` ${new Date(t.createdAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : ""} · ${t.description}`} className="block w-full text-[10px] font-normal text-muted-foreground" /></span>
            <span className="shrink-0 text-sm font-semibold tabular-nums">{brl(t.amount)}</span>
          </Button>
          <Button variant="ghost" size="icon" className="size-7 shrink-0 text-muted-foreground" aria-label={`Excluir transferência ${t.description}`} onClick={()=>setRemove(t)}><Trash2 className="size-3.5"/></Button>
        </li>)}</ul>
      </SheetContent>
    </Sheet>
    <TransactionSheet open={Boolean(edit) || adding} onOpenChange={v => {if(!v){setEdit(null);setAdding(false);}}} defaultType="transferencia" edit={edit ?? undefined}/>
    <Sheet open={Boolean(remove)} onOpenChange={v=>{if(!v)setRemove(null);}}><SheetContent side="bottom" className="rounded-t-3xl"><SheetHeader><SheetTitle>Excluir transferência?</SheetTitle></SheetHeader><p className="py-4 text-sm text-muted-foreground">{remove?.description} · {remove && brl(remove.amount)}</p><div className="flex gap-2"><Button variant="outline" className="flex-1" onClick={()=>setRemove(null)}>Cancelar</Button><Button variant="destructive" className="flex-1" onClick={()=>{if(!remove)return;const t=remove;state.removeTransaction(t.id);setRemove(null);setOpen(false);toast("Transferência excluída",{action:{label:"Desfazer",onClick:()=>state.restoreTransactions([t])}});}}>Excluir</Button></div></SheetContent></Sheet>
  </>;
}