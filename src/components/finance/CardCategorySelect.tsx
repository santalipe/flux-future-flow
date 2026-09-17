import { useMemo, useState } from "react";
import { Check, Plus, X } from "lucide-react";
import { useFinance } from "@/lib/finance/store";

/** Seletor de categoria com criação rápida de novas categorias. */
export function CardCategorySelect({
  value,
  onChange,
  className = "",
}: {
  value: string;
  onChange: (categoryId: string) => void;
  className?: string;
}) {
  const { categories, addCategory } = useFinance();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");

  const options = useMemo(
    () => categories
      .filter((c) => !c.isCard && (c.kind === "despesa" || c.kind === "both"))
      .sort((a, b) => a.name.localeCompare(b.name)),
    [categories],
  );

  const create = () => {
    const n = name.trim();
    if (!n) return;
    const existing = options.find((c) => c.name.toLowerCase() === n.toLowerCase());
    const id = existing?.id ?? addCategory({
      name: n,
      kind: "despesa",
      color: `#${Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, "0")}`,
    });
    onChange(id);
    setName("");
    setCreating(false);
  };

  if (creating) {
    return (
      <div className={`flex items-center gap-2 ${className}`}>
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") create();
            if (e.key === "Escape") { setName(""); setCreating(false); }
          }}
          placeholder="Nova categoria"
          className="min-w-0 flex-1 rounded-2xl border bg-background px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
        />
        <button
          type="button"
          onClick={create}
          aria-label="Criar categoria"
          className="press grid h-9 w-9 shrink-0 place-items-center rounded-full bg-foreground text-background"
        >
          <Check className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => { setName(""); setCreating(false); }}
          aria-label="Cancelar"
          className="press grid h-9 w-9 shrink-0 place-items-center rounded-full border bg-background"
        >
          <X className="h-4 w-4 text-muted-foreground" />
        </button>
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Categoria"
        className="min-w-0 flex-1 rounded-2xl border bg-background px-3 py-2.5 text-sm outline-none"
      >
        <option value="">Sem categoria</option>
        {options.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <button
        type="button"
        onClick={() => setCreating(true)}
        aria-label="Nova categoria"
        className="press grid h-9 w-9 shrink-0 place-items-center rounded-full border bg-background"
      >
        <Plus className="h-4 w-4 text-muted-foreground" />
      </button>
    </div>
  );
}
