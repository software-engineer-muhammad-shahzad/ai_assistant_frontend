import { AlertCircle, RefreshCw, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** Nothing to show: what is missing and what to do about it. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      <div className="flex size-12 items-center justify-center rounded-full bg-surface-muted text-muted-foreground">
        <Icon className="size-6" aria-hidden="true" />
      </div>
      <h2 className="text-base font-semibold">{title}</h2>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** Something could not be loaded: what, why, and "Try again". */
export function ErrorNotice({
  title,
  message,
  onRetry,
  action,
  className,
}: {
  title: string;
  message: string;
  /** Shows the "Try again" button. */
  onRetry?: () => void;
  /** Another way out, instead of or next to "Try again". */
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div role="alert" className={cn("flex gap-3 rounded-lg border border-danger/30 bg-danger-bg p-4 text-sm text-danger", className)}>
      <AlertCircle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        <p className="mt-1 break-words">{message}</p>
        {(onRetry || action) && (
          <div className="mt-3 flex flex-wrap gap-2">
            {onRetry && (
              <Button variant="secondary" size="sm" onClick={onRetry}>
                <RefreshCw /> Try again
              </Button>
            )}
            {action}
          </div>
        )}
      </div>
    </div>
  );
}

/** Grey bars in the place of the rows while a list loads for the first time. */
export function LoadingRows({ label, rows = 5, bare = false }: { label: string; rows?: number; bare?: boolean }) {
  const bars = Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-11" />);
  const props = { role: "status", "aria-busy": true, "aria-label": label } as const;
  return bare ? (
    <div {...props} className="space-y-3 p-4">{bars}</div>
  ) : (
    <Card {...props} className="space-y-3 p-4">{bars}</Card>
  );
}
