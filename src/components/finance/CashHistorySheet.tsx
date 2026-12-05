import { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Check, History, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useFinance } from "@/lib/finance/store";
import { useBrl } from "@/lib/finance/money";
import { cashHistoryRows, cashStampLabel, emptyCashHistoryFilters, type CashHistoryFilters } from "@/lib/finance/cash-history";
import { LongPressText } from "./LongPressText";

function HistorySelect({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[] }) {
  return <Select value={value} onValueChange={onChange}>
    <SelectTrigger aria-label={label} className="min-w-0 text-xs"><SelectValue /></SelectTrigger>
    <SelectContent>{options.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
  </Select>;
}

export function CashHistoryButton() {
  const state = useFinance();
  const brl = useBrl();
  const [open, setOpen] = useState(false);
  const [expandedFilters, setExpandedFilters] = useState(false);
  const [filters, setFilters] = useState<CashHistoryFilters>(emptyCashHistoryFilters);
  const setFilter = <K extends keyof CashHistoryFilters>(key: K, value: CashHistoryFilters[K]) => setFilters(current => ({ ...current, [key]: value }));
  const rows = useMemo(() => cashHistoryRows(state.transactions, state.categories, filters), [state.transactions, state.categories, filters]);
  const activeFilters = Object.entries(filters).filter(([key, value]) => value !== emptyCashHistoryFilters[key as keyof CashHistoryFilters]).length;
  return <>
    <Button variant="ghost" size="icon" title="Histórico à vista" aria-label="Histórico à vista" className="press size-7 rounded-full border border-current/20 opacity-70 hover:opacity-100" onClick={e => { e.stopPropagation(); setOpen(true); }}><History className="size-3.5" /></Button>
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side="bottom" className="flex max-h-[88dvh] flex-col gap-0 overflow-hidden rounded-t-3xl">
        <SheetHeader><SheetTitle>Histórico à vista</SheetTitle></SheetHeader>
        <div className="mt-4 flex items-center gap-2">
          <Input aria-label="Buscar movimentações" placeholder="Buscar" value={filters.search} onChange={e => setFilter("search", e.target.value)} className="min-w-0 flex-1" />
          <Button variant={expandedFilters ? "secondary" : "outline"} size="icon" title="Filtros do histórico" aria-label="Filtros do histórico" aria-expanded={expandedFilters} onClick={() => setExpandedFilters(value => !value)} className="relative shrink-0"><SlidersHorizontal className="size-4" />{activeFilters > 0 && <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-primary text-[9px] text-primary-foreground">{activeFilters}</span>}</Button>
        </div>
        {expandedFilters && <div className="mt-3 grid grid-cols-2 gap-2">
          <HistorySelect label="Filtrar por tipo" value={filters.type} onChange={value => { if (value === "all" || value === "despesa" || value === "receita") setFilter("type", value); }} options={[{ value: "all", label: "Despesas e receitas" }, { value: "despesa", label: "Despesas" }, { value: "receita", label: "Receitas" }]} />
          <HistorySelect label="Filtrar por status" value={filters.status} onChange={value => { if (value === "all" || value === "done" || value === "pending") setFilter("status", value); }} options={[{ value: "all", label: "Todos os status" }, { value: "done", label: "Já efetuados" }, { value: "pending", label: "Não efetuados" }]} />
          <HistorySelect label="Filtrar por conta" value={filters.account} onChange={value => setFilter("account", value)} options={[{ value: "all", label: "Todas as contas" }, ...state.accounts.map(a => ({ value: a.id, label: a.name }))]} />
          <HistorySelect label="Filtrar por categoria" value={filters.category} onChange={value => setFilter("category", value)} options={[{ value: "all", label: "Todas as categorias" }, { value: "none", label: "Sem categoria" }, ...state.categories.filter(c => !c.isCard).map(c => ({ value: c.id, label: c.name }))]} />
          <label className="min-w-0 text-[10px] text-muted-foreground">Registro ou confirmação · de<Input type="date" aria-label="Período inicial" value={filters.from} onChange={e => setFilter("from", e.target.value)} className="mt-1 min-w-0 w-full text-xs" /></label>
          <label className="min-w-0 text-[10px] text-muted-foreground">até<Input type="date" aria-label="Período final" value={filters.to} onChange={e => setFilter("to", e.target.value)} className="mt-1 min-w-0 w-full text-xs" /></label>
          {activeFilters > 0 && <Button variant="ghost" size="sm" className="col-span-2 h-7 text-xs text-muted-foreground" onClick={() => setFilters(emptyCashHistoryFilters)}>Limpar filtros</Button>}
        </div>}
        <p className="my-3 text-[11px] text-muted-foreground">{rows.length} {rows.length === 1 ? "movimentação" : "movimentações"}</p>
        <div className="min-h-0 overflow-y-auto pb-4">
          {!rows.length && <p className="py-8 text-center text-sm text-muted-foreground">Nenhuma movimentação encontrada.</p>}
          <ul className="divide-y divide-border/50">{rows.map(t => {
            const account = state.accounts.find(a => a.id === t.accountId)?.name ?? "Conta removida";
            const category = state.categories.find(c => c.id === t.categoryId)?.name ?? "Sem categoria";
            return <li key={t.id} className="flex items-start gap-2.5 py-3">
              <span className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-full ${t.type === "receita" ? "bg-income-soft text-income" : "bg-expense-soft text-expense"}`}>{t.type === "receita" ? <ArrowDownLeft className="size-3.5" /> : <ArrowUpRight className="size-3.5" />}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2"><LongPressText text={t.description} className="min-w-0 flex-1 text-sm font-medium" /><span className={`shrink-0 text-sm font-semibold tabular-nums ${t.type === "receita" ? "text-income" : "text-foreground"}`}>{brl(t.amount)}</span></div>
                <LongPressText text={`${account} · ${category} · ${t.date.split("-").reverse().join("/")}`} className="mt-0.5 block text-[10px] text-muted-foreground" />
                <p className="mt-1 text-[10px] tabular-nums text-muted-foreground/70">registro · {cashStampLabel(t.createdAt)}</p>
                <p className="flex items-center gap-1 text-[10px] tabular-nums text-muted-foreground/70">{t.done ? <><Check className="size-3 shrink-0" />efetuado · {cashStampLabel(t.doneAt)}</> : "não efetuado"}</p>
              </div>
            </li>;
          })}</ul>
        </div>
      </SheetContent>
    </Sheet>
  </>;
}