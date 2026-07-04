import type { ReactNode } from "react";
import { BottomNav } from "./BottomNav";

export function AppShell({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-background">
      <div className="mx-auto max-w-md">
        <header className="px-5 pt-[max(env(safe-area-inset-top),20px)] pb-2 flex items-end justify-between gap-3">
          <div className="min-w-0">
            {subtitle && (
              <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
                {subtitle}
              </div>
            )}
            <h1 className="text-[26px] leading-tight font-semibold tracking-tight truncate">
              {title}
            </h1>
          </div>
          {action}
        </header>
        <main className="px-4 pb-32 pt-2 space-y-4">{children}</main>
      </div>
      <BottomNav />
    </div>
  );
}