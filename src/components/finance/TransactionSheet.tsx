import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { useFinance } from "@/lib/finance/store";
import type { Transaction, TxType } from "@/lib/finance/types";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";

import { toast } from "sonner";
import { centsToNumber, currentDateParts, dayOfISO, daysInMonth, horizonEndRel, isoDate, maskCents, onlyDigits, relMonth, splitRelMonth } from "@/lib/finance/calc";
import { DatePickerField } from "@/components/finance/DatePickerField";
import { scrollFieldIntoView } from "@/lib/use-keyboard-inset";
import { transferError } from "@/lib/finance/transfers";
import { CompactNumberInput } from "@/components/finance/CompactNumberInput";
import { defaultTransactionDone } from "@/lib/finance/transaction-status";

const types: { value: TxType; label: string; color: string }[] = [
  { value: "receita", label: "Receita", color: "bg-income-soft text-income" },
  { value: "despesa", label: "Despesa", color: "bg-expense-soft text-expense" },
  { value: "investimento", label: "Investir", color: "bg-accent text-investment" },
  { value: "transferencia", label: "Transferir", color: "bg-info-soft text-info" },
];

export function TransactionSheet({
  trigger,
  scenarioId,
  defaultType,
  edit,
  open: openProp,
  onOpenChange,
}: {
  trigger?: React.ReactNode;
  scenarioId?: string;
  defaultType?: TxType;
  edit?: Transaction;
  open?: boolean;
  onOpenChange?: (v: boolean) => void;
}) {
  const {
    addTransaction,
    updateTransactionScope,
    makeTransactionRecurring,
    addCategory,
    updateCategory,
    accounts,
    categories,
    transactions,
  } = useFinance();
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const setOpen = (v: boolean) => { onOpenChange ? onOpenChange(v) : setOpenState(v); };
  const [type, setType] = useState<TxType>(defaultType ?? "despesa");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const now = currentDateParts();
  const [month, setMonth] = useState(now.month);
  const [day, setDay] = useState(now.day);
  // `month` é índice relativo ao ano atual: 12 = janeiro do ano seguinte.
  const real = splitRelMonth(now.year, month);
  const maxDay = daysInMonth(real.year, real.month);
  const safeDay = Math.min(Math.max(day, 1), maxDay);
  const date = isoDate(real.year, real.month, safeDay);
  const editRel = edit
    ? relMonth(Number(edit.date.slice(0, 4)), Number(edit.date.slice(5, 7)) - 1, now.year)
    : now.month;
  const baseMonth = edit ? Math.min(editRel, now.month) : now.month;
  const horizonEnd = horizonEndRel(now.year);
  const maxRec = horizonEnd - month + 1;

  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [toAccountId, setToAccountId] = useState(accounts[1]?.id ?? "");
  const [categoryId, setCategoryId] = useState<string>("");
  const [notes, setNotes] = useState("");
  const [recurring, setRecurring] = useState(false);
  const [alreadyDone, setAlreadyDone] = useState(true);
  const [recMonths, setRecMonths] = useState("all");
  const [installments, setInstallments] = useState("1");
  // As opções extras (categoria, já efetuado, recorrência, observação) ficam
  // escondidas por padrão — sempre que a folha abre, inclusive na edição.
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [catsOpen, setCatsOpen] = useState(false);
  const [doneOpen, setDoneOpen] = useState(false);
  const [recOpen, setRecOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [scope, setScope] = useState<"one" | "future" | "all">("future");
  const [catFormOpen, setCatFormOpen] = useState(false);
  const [catName, setCatName] = useState("");
  const [catEditId, setCatEditId] = useState<string | null>(null);

  const groupCount = edit?.groupId
    ? transactions.filter((t) => t.groupId === edit.groupId).length
    : 0;
  const hasGroup = groupCount > 1;


  useEffect(() => {
    if (defaultType) setType(defaultType);
  }, [defaultType]);

  useEffect(() => {
    if (!open || !edit) return;
    setType(edit.type);
    setDescription(edit.description);
    setAmount(String(Math.round(edit.amount * 100)));
    setMonth(relMonth(Number(edit.date.slice(0, 4)), Number(edit.date.slice(5, 7)) - 1, now.year));
    setDay(dayOfISO(edit.date));
    setAccountId(edit.accountId);
    if (edit.toAccountId) setToAccountId(edit.toAccountId);
    setCategoryId(edit.categoryId ?? "");
    setNotes(edit.notes ?? "");
    setCatsOpen(false);
    setDoneOpen(false);
    setRecOpen(false);
    setRecurring(false);
    setAlreadyDone(false);
    setRecMonths("all");
    setInstallments("1");
    setScope("future");
    setCatFormOpen(false);
    setCatEditId(null);
    setCatName("");
  }, [open, edit]);

  useEffect(() => {
    if (!accountId && accounts[0]) setAccountId(accounts[0].id);
  }, [accounts, accountId]);

  useEffect(() => {
    if (type !== "transferencia" && type !== "investimento") return;
    if (!accounts.some((a) => a.id === toAccountId && a.id !== accountId)) {
      setToAccountId(accounts.find((a) => a.id !== accountId)?.id ?? "");
    }
  }, [accounts, accountId, toAccountId, type]);

  const relevantCats = categories.filter(
    (c) => c.kind === (type === "receita" ? "receita" : "despesa") || c.kind === "both"
  );
  const selectedCat = categories.find((c) => c.id === categoryId);

  const isMove = type === "transferencia" || type === "investimento";
  // As extras começam escondidas, sempre — inclusive ao editar.
  const showExtras = extrasOpen;
  const extrasHint =
    Boolean(categoryId) || !alreadyDone || recurring || Boolean(notes.trim());

  // Toda vez que a folha abre, as extras voltam a ficar escondidas.
  useEffect(() => {
    if (!open) return;
    setExtrasOpen(false);
    setCatsOpen(false);
    setDoneOpen(false);
    setRecOpen(false);
    setNotesOpen(false);
  }, [open]);

  const toggleExtras = () => setExtrasOpen((v) => !v);

  // Histórico de descrições do mesmo tipo de lançamento (mais usadas/recentes primeiro).
  const descHistory = useMemo(() => {
    const stats = new Map<string, { count: number; last: string }>();
    for (const t of transactions) {
      if (t.type !== type) continue;
      const label = t.description.trim();
      if (!label || (edit && t.id === edit.id)) continue;
      const key = label.toLowerCase();
      const prev = stats.get(key);
      if (prev) {
        prev.count += 1;
        if (t.date > prev.last) prev.last = t.date;
      } else {
        stats.set(key, { count: 1, last: t.date });
      }
    }
    const labels = new Map<string, string>();
    for (const t of transactions) {
      const label = t.description.trim();
      if (label) labels.set(label.toLowerCase(), label);
    }
    return [...stats.entries()]
      .sort((a, b) => b[1].count - a[1].count || b[1].last.localeCompare(a[1].last))
      .map(([key]) => labels.get(key) ?? key);
  }, [transactions, type, edit]);

  const descSuggestions = useMemo(() => {
    const q = description.trim().toLowerCase();
    const list = q
      ? descHistory.filter((d) => d.toLowerCase().includes(q) && d.toLowerCase() !== q)
      : descHistory;
    return list.slice(0, 8);
  }, [descHistory, description]);


  const palette = ["#22c55e", "#0ea5e9", "#5b6cff", "#a855f7", "#ef4444", "#f59e0b", "#94a3b8"];

  const saveCategory = () => {
    const name = catName.trim();
    if (!name) {
      toast.error("Informe o nome da categoria.");
      return;
    }
    if (catEditId) {
      updateCategory(catEditId, { name });
      toast.success("Categoria atualizada");
    } else {
      const color = palette[categories.length % palette.length];
      const id = addCategory({ name, kind: type === "receita" ? "receita" : "despesa", color });
      setCategoryId(id);
      toast.success("Categoria criada");
    }
    setCatFormOpen(false);
    setCatEditId(null);
    setCatName("");
  };

  const submit = () => {
    const value = centsToNumber(amount);
    if (type === "transferencia") {
      const error = transferError({ accountId, toAccountId, amount: value }, { accounts });
      if (error) { toast.error(error); return; }
    }
    if (!description.trim() || !value || value <= 0) {
      toast.error("Preencha descrição e valor.");
      return;
    }
    const inst = parseInt(installments, 10) || 1;
    if (edit) {
      updateTransactionScope(
        edit.id,
        {
          type,
          description: description.trim(),
          amount: value,
          date,
          accountId,
          toAccountId: type === "transferencia" || type === "investimento" ? toAccountId : undefined,
          categoryId: type === "transferencia" ? undefined : categoryId || undefined,
          notes: notes.trim() || undefined,
        },
        hasGroup ? scope : "one",
      );
      if (recurring) makeTransactionRecurring(edit.id, recMonths === "all" ? undefined : Number(recMonths));
      toast.success(
        hasGroup && scope !== "one"
          ? "Série atualizada"
          : recurring
            ? "Lançamento agora é recorrente"
            : "Lançamento atualizado",
      );
      setOpen(false);
      return;
    }

    addTransaction({
      type,
      description: description.trim(),
      amount: value,
      date,
      accountId,
      toAccountId: type === "transferencia" || type === "investimento" ? toAccountId : undefined,
      categoryId: type === "transferencia" ? undefined : categoryId || undefined,
      notes: notes.trim() || undefined,
      scenarioId,
      done: alreadyDone,
      doneAt: alreadyDone ? date : undefined,
      recurrence: recurring ? "monthly" : "none",
      recurrenceMonths: recurring && recMonths !== "all" ? Number(recMonths) : undefined,
      installments: !recurring && inst > 1 ? inst : undefined,
    });
    toast.success(alreadyDone ? "Lançamento efetuado" : "Lançamento adicionado");
    setOpen(false);
    setDescription(""); setAmount(""); setNotes(""); setRecurring(false); setAlreadyDone(true); setRecMonths("all"); setInstallments("1");
    setCatsOpen(false); setDoneOpen(false); setRecOpen(false); setNotesOpen(false);
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      {trigger && <SheetTrigger asChild>{trigger}</SheetTrigger>}
      <SheetContent side="bottom" className="rounded-t-3xl max-h-[92dvh] overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="text-xl">{edit ? "Editar lançamento" : "Novo lançamento"}</SheetTitle>
        </SheetHeader>
        <div className="mt-4 space-y-5">
          <div className="grid grid-cols-4 gap-2">
            {types.map((t) => (
              <button
                key={t.value}
                onClick={() => setType(t.value)}
                className={`rounded-2xl px-2 py-3 text-xs font-medium border transition-all ${
                  type === t.value ? `${t.color} border-transparent` : "bg-muted text-muted-foreground border-transparent"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <Label>Valor</Label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-base text-muted-foreground">R$</span>
              <Input
                inputMode="numeric"
                placeholder="0,00"
                value={amount ? maskCents(amount) : ""}
                onFocus={(e) => { setAmount(""); scrollFieldIntoView(e.currentTarget); }}
                onChange={(e) => setAmount(onlyDigits(e.target.value))}
                className="text-2xl h-14 font-semibold pl-12 tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Descrição</Label>
            <Input
              list="tx-desc-history"
              autoComplete="on"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex.: Mercado do mês"
            />
            <datalist id="tx-desc-history">
              {descHistory.map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
            {descSuggestions.length > 0 && (
              <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 no-scrollbar">
                {descSuggestions.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDescription(d)}
                    className="shrink-0 rounded-full bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground whitespace-nowrap"
                  >
                    {d}
                  </button>
                ))}
              </div>
            )}
          </div>


          <div className="grid grid-cols-3 items-end gap-2">
            <div className="col-span-2 space-y-1">
              <DatePickerField
                value={date}
                minDate={isoDate(splitRelMonth(now.year, baseMonth).year, splitRelMonth(now.year, baseMonth).month, 1)}
                maxDate={isoDate(splitRelMonth(now.year, horizonEnd).year, splitRelMonth(now.year, horizonEnd).month, daysInMonth(splitRelMonth(now.year, horizonEnd).year, splitRelMonth(now.year, horizonEnd).month))}
                onChange={(iso) => {
                  setDay(dayOfISO(iso));
                  setMonth(relMonth(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, now.year));
                  if (!edit && (type === "despesa" || type === "receita")) {
                    setAlreadyDone(defaultTransactionDone(iso));
                  }
                }}
              />
            </div>
            <div className="space-y-1">
              {isMove && (
                <Label className="block text-[11px] font-normal text-muted-foreground">De</Label>
              )}
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                aria-label={isMove ? "Conta de origem" : "Conta"}
                className="w-full h-11 rounded-xl border bg-background px-3 text-sm"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>
          </div>

          {(type === "transferencia" || type === "investimento") && (
            <div className="space-y-2">
              <Label>Para</Label>
              <select
                value={toAccountId}
                aria-label="Conta de destino"
                onChange={(e) => setToAccountId(e.target.value)}
                className="w-full h-10 rounded-md border bg-background px-3 text-sm"
              >
                {accounts.filter((a) => a.id !== accountId).map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>
          )}

          {edit && hasGroup && (
            <div className="rounded-2xl bg-muted/60 p-4 space-y-3">
              <div>
                <div className="text-sm font-medium">Aplicar alteração em</div>
                <div className="text-xs text-muted-foreground">
                  Série de {groupCount} lançamentos (recorrência/parcelas)
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { v: "one", label: "Só este" },
                  { v: "future", label: "Este e próximos" },
                  { v: "all", label: "Todos" },
                ] as const).map((o) => (
                  <button
                    key={o.v}
                    onClick={() => setScope(o.v)}
                    className={`rounded-xl px-2 py-2 text-[11px] font-medium transition-all ${
                      scope === o.v ? "bg-foreground text-background" : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
          <div
            className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
              showExtras ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
            }`}
          >
            <div className="min-h-0 overflow-hidden" inert={!showExtras || undefined}>
              <div className="space-y-4">
                {type !== "transferencia" && (
                  <div className="rounded-2xl bg-muted/60 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="shrink-0 text-sm font-medium">Categoria</span>
                        <button
                          type="button"
                          onClick={() => setCatsOpen((v) => !v)}
                          className="shrink-0 rounded-full bg-muted px-2 py-1 text-xs font-medium text-info"
                        >
                          {catsOpen ? "Ocultar" : "Mostrar"}
                        </button>
                      </div>
                      <button
                        onClick={() => {
                          setCatEditId(null);
                          setCatName("");
                          setCatFormOpen((v) => !v);
                        }}
                        className="shrink-0 text-xs font-medium text-info"
                      >
                        + Nova
                      </button>
                    </div>
                    {!catsOpen && (
                      <div className="mt-2 flex min-w-0 items-center gap-2">
                        <span
                          aria-hidden
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ background: selectedCat?.color ?? "var(--muted-foreground)" }}
                        />
                        <span className="break-words text-xs text-muted-foreground">
                          {selectedCat ? selectedCat.name : "Nenhuma selecionada"}
                        </span>
                      </div>
                    )}
                    <div
                      className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                        catsOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                      }`}
                    >
                      <div className="min-h-0 overflow-hidden" inert={!catsOpen || undefined}>
                        <div className="flex flex-wrap gap-2 pt-3">
                          {relevantCats.map((c) => (
                            <button
                              key={c.id}
                              onClick={() => setCategoryId(c.id)}
                              onDoubleClick={() => {
                                setCatEditId(c.id);
                                setCatName(c.name);
                                setCatFormOpen(true);
                              }}
                              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                                categoryId === c.id
                                  ? "bg-foreground text-background border-transparent"
                                  : "bg-muted text-muted-foreground border-transparent"
                              }`}
                            >
                              {c.name}
                            </button>
                          ))}
                          {categoryId && !catFormOpen && (
                            <button
                              onClick={() => {
                                const c = categories.find((x) => x.id === categoryId);
                                if (!c) return;
                                setCatEditId(c.id);
                                setCatName(c.name);
                                setCatFormOpen(true);
                              }}
                              className="px-3 py-1.5 rounded-full text-xs font-medium bg-muted text-muted-foreground"
                            >
                              Renomear
                            </button>
                          )}
                        </div>
                        {catFormOpen && (
                          <div className="flex items-center gap-2 pt-1">
                            <Input
                              value={catName}
                              onChange={(e) => setCatName(e.target.value)}
                              placeholder={catEditId ? "Novo nome" : "Nome da categoria"}
                            />
                            <Button onClick={saveCategory} className="h-10 rounded-xl px-4">
                              {catEditId ? "Salvar" : "Criar"}
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {!edit && (
                  <SectionBox
                    title="Já efetuado"
                    hint={
                      alreadyDone
                        ? "Concluído: abate direto do saldo da conta"
                        : "Previsto: entra na projeção sem abater o saldo"
                    }
                    summary={alreadyDone ? "Sim" : "Não"}
                    open={doneOpen}
                    onToggle={() => setDoneOpen((v) => !v)}
                    right={<Switch checked={alreadyDone} onCheckedChange={setAlreadyDone} />}
                  >
                    <p className="text-xs text-muted-foreground">
                      {alreadyDone
                        ? "O valor já saiu da conta; desative para deixar como previsto."
                        : "Ative quando o valor já tiver sido pago."}
                    </p>
                  </SectionBox>
                )}

                <SectionBox
                  title="Recorrente mensal"
                  hint={
                    recurring
                      ? recMonths === "all"
                        ? `Repete até dezembro de 2027 (${maxRec}x)`
                        : `Repete por ${recMonths} meses`
                      : "Repete o lançamento todo mês"
                  }
                  summary={recurring ? "Ativado" : "Não"}
                  open={recOpen}
                  onToggle={() => setRecOpen((v) => !v)}
                  right={
                    <Switch
                      checked={recurring}
                      onCheckedChange={(v) => {
                        setRecurring(v);
                        if (v) setRecOpen(true);
                      }}
                    />
                  }
                >
                  <div className="space-y-3">
                    {recurring && (
                      <div className="flex items-center justify-between gap-3">
                        <Label className="text-sm">Quantidade de meses</Label>
                        <select
                          value={recMonths}
                          onChange={(e) => setRecMonths(e.target.value)}
                          className="h-10 rounded-md border bg-background px-3 text-sm tabular-nums"
                        >
                          <option value="all">Até dez/2027</option>
                          {Array.from({ length: maxRec }, (_, i) => i + 1).map((n) => (
                            <option key={n} value={String(n)}>{n}x</option>
                          ))}
                        </select>
                      </div>
                    )}
                    {!edit && !recurring && (
                      <div className="flex items-center justify-between gap-3">
                        <Label className="text-sm">Parcelas</Label>
                        <CompactNumberInput
                          aria-label="Número de parcelas"
                          min={1}
                          max={24}
                          value={installments}
                          onChange={setInstallments}
                          className="w-20 text-right"
                        />
                      </div>
                    )}
                  </div>
                </SectionBox>

                <SectionBox
                  title="Observação"
                  hint="Anotações extras do lançamento (opcional)"
                  open={notesOpen}
                  onToggle={() => setNotesOpen((v) => !v)}
                >
                  <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
                </SectionBox>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleExtras}
            aria-expanded={showExtras}
            className="press mx-auto mt-1 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium text-muted-foreground/90"
          >
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-300 ${showExtras ? "rotate-180" : ""}`}
            />
            {showExtras ? "Menos opções" : "Mais opções"}
            {!showExtras && extrasHint && <span className="h-1 w-1 rounded-full bg-info" />}
          </button>
          </div>

          <Button onClick={submit} disabled={type === "transferencia" && accounts.length < 2} className="w-full h-12 rounded-2xl text-base">
            {edit ? "Salvar alterações" : "Salvar lançamento"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** Seção recolhível do formulário de lançamento (título + conteúdo opcional). */
function SectionBox({
  title, hint, summary, right, open, onToggle, children,
}: {
  title: string;
  hint?: string;
  summary?: string;
  right?: ReactNode;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="rounded-2xl bg-muted/60 p-4">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onToggle}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "" : "-rotate-90"}`}
          />
          <span className="min-w-0">
            <span className="block text-sm font-medium">{title}</span>
            {open
              ? hint && <span className="block text-xs text-muted-foreground">{hint}</span>
              : summary && <span className="block break-words text-xs text-muted-foreground">{summary}</span>}
          </span>
        </button>
        {right}
      </div>
      <div
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <div className="min-h-0 overflow-hidden" inert={!open || undefined}>
          <div className="pt-3">{children}</div>
        </div>
      </div>
    </div>
  );
}