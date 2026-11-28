import { Ban, CheckCircle2, Clock, Lock, ShieldCheck, User as UserIcon } from "lucide-react";
import type { Role, UserStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export function RoleBadge({ role, className }: { role: Role; className?: string }) {
  const admin = role === "ADMIN";
  const Icon = admin ? ShieldCheck : UserIcon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium",
        admin ? "bg-accent text-accent-foreground" : "bg-surface-muted text-muted-foreground",
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {admin ? "Administrator" : "User"}
    </span>
  );
}

const STATUS: Record<UserStatus, { label: string; className: string; Icon: typeof Ban }> = {
  active: { label: "Active", className: "bg-success-bg text-success", Icon: CheckCircle2 },
  disabled: { label: "Disabled", className: "bg-danger-bg text-danger", Icon: Ban },
  locked: { label: "Locked", className: "bg-warning-bg text-warning", Icon: Lock },
  expired: { label: "Expired", className: "bg-warning-bg text-warning", Icon: Clock },
};

/** Icon + text, so the status is never shown by colour alone. */
export function UserStatusBadge({ status }: { status: UserStatus }) {
  const { label, className, Icon } = STATUS[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {label}
    </span>
  );
}
