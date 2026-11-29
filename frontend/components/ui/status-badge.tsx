import { Archive, CheckCircle2, Clock, Loader2, XCircle, type LucideIcon } from "lucide-react";
import type { DocStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * One colour meaning everywhere:
 *   success = ready / active / verified / fine      info    = in progress / starts later
 *   warning = waiting for someone or something      danger  = failed / blocked / a problem
 *   neutral = finished or switched off
 */
export type Tone = "success" | "info" | "warning" | "danger" | "neutral" | "brand";

const TONES: Record<Tone, string> = {
  success: "bg-success-bg text-success",
  info: "bg-info-bg text-info",
  warning: "bg-warning-bg text-warning",
  danger: "bg-danger-bg text-danger",
  neutral: "bg-surface-muted text-muted-foreground",
  brand: "bg-accent text-accent-foreground",
};

export function Badge({ tone = "brand", className, ...props }: React.HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium",
        TONES[tone],
        className,
      )}
      {...props}
    />
  );
}

/** Icon + text, so a status is never shown by colour alone. */
export function StatusPill({
  tone,
  icon: Icon,
  spin,
  className,
  children,
}: {
  tone: Tone;
  icon: LucideIcon;
  spin?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Badge tone={tone} className={className}>
      <Icon className={cn("size-3.5 shrink-0", spin && "animate-spin")} aria-hidden="true" />
      {children}
    </Badge>
  );
}

const DOCUMENT: Record<DocStatus, { label: string; tone: Tone; icon: LucideIcon; spin?: boolean }> = {
  ready: { label: "Ready", tone: "success", icon: CheckCircle2 },
  processing: { label: "Processing", tone: "info", icon: Loader2, spin: true },
  pending: { label: "Pending", tone: "warning", icon: Clock },
  failed: { label: "Failed", tone: "danger", icon: XCircle },
  archived: { label: "Archived", tone: "neutral", icon: Archive },
};

/** The status of a document. */
export function StatusBadge({ status }: { status: DocStatus }) {
  const { label, tone, icon, spin } = DOCUMENT[status];
  return (
    <StatusPill tone={tone} icon={icon} spin={spin}>
      {label}
    </StatusPill>
  );
}
