import type { ReactNode } from "react";

export function StatCard({
  label,
  value,
  hint,
  tone = "default",
  icon,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "default" | "income" | "expense" | "info";
  icon?: ReactNode;
}) {
  const toneMap: Record<string, string> = {
    default: "bg-card",
    income: "bg-income-soft/60",
    expense: "bg-expense-soft/60",
    info: "bg-info-soft/60",
  };
  const valueTone: Record<string, string> = {
    default: "text-foreground",
    income: "text-income",
    expense: "text-expense",
    info: "text-info",
  };
  return (
    <div className={`rounded-2xl border p-4 shadow-soft ${toneMap[tone]}`}>
      <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
        <span>{label}</span>
        {icon}
      </div>
      <div className={`mt-2 text-2xl font-semibold tracking-tight ${valueTone[tone]}`}>{value}</div>
      {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}