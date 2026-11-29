import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

/** One big number above a list. `danger` colours the icon when the number is not zero. */
export function StatCard({
  label,
  value,
  icon: Icon,
  danger = false,
}: {
  label: string;
  /** null = not known yet. */
  value: number | null;
  icon: LucideIcon;
  danger?: boolean;
}) {
  return (
    <Card className="flex items-center gap-4 p-4">
      <div
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-md",
          danger && (value ?? 0) > 0 ? "bg-danger-bg text-danger" : "bg-accent text-accent-foreground",
        )}
      >
        <Icon className="size-5" aria-hidden="true" />
      </div>
      <div>
        <p className="text-2xl font-semibold tabular-nums">{value === null ? "—" : formatNumber(value)}</p>
        <p className="text-sm text-muted-foreground">{label}</p>
      </div>
    </Card>
  );
}
