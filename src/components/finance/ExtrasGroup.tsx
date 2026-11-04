import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

/**
 * Agrupador discreto de opções extras: o conteúdo fica escondido por padrão e
 * só aparece ao tocar em "Mais opções" — o mesmo gesto da folha de lançamento.
 */
export function ExtrasGroup({
  children,
  hint,
}: {
  children: ReactNode;
  /** Ponto de aviso quando há algo preenchido lá dentro. */
  hint?: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div>
      <div
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <div className="min-h-0 overflow-hidden" inert={!open || undefined}>
          <div className="space-y-3 pb-1">{children}</div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="press mx-auto flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium text-muted-foreground/90"
      >
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform duration-300 ${open ? "rotate-180" : ""}`}
        />
        {open ? "Menos opções" : "Mais opções"}
        {!open && hint && <span className="h-1 w-1 rounded-full bg-info" />}
      </button>
    </div>
  );
}
