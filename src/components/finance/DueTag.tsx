import type { DueUrgency } from "@/lib/finance/calc";

/** Anel/realce lateral elegante para linhas com vencimento próximo. */
export function urgencyRowClass(u: DueUrgency, opts?: { noFill?: boolean }) {
  const noFill = opts?.noFill ?? false;
  switch (u) {
    case "late":
      return noFill
        ? "relative before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-full before:bg-expense"
        : "relative bg-expense/[0.055] before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-full before:bg-expense";
    case "today":
      return noFill
        ? "relative before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-full before:bg-amber-500"
        : "relative bg-amber-500/[0.07] before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-full before:bg-amber-500";
    case "tomorrow":
      return "relative before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-full before:bg-amber-500/40";
    default:
      return "";
  }
}

const LABEL: Record<Exclude<DueUrgency, null>, string> = {
  late: "atrasado",
  today: "hoje",
  tomorrow: "amanhã",
};

const STYLE: Record<Exclude<DueUrgency, null>, string> = {
  late: "bg-expense-soft text-expense",
  today: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  tomorrow: "bg-muted text-muted-foreground",
};

export function DueTag({ urgency, suffix }: { urgency: DueUrgency; suffix?: string }) {
  if (!urgency) return null;
  return (
    <span
      className={`ml-1.5 shrink-0 rounded-full px-1.5 py-[1px] text-[10px] font-semibold tracking-wide ${STYLE[urgency]}`}
    >
      {LABEL[urgency]}
      {urgency === "late" && suffix ? ` ${suffix}` : ""}
    </span>
  );
}
