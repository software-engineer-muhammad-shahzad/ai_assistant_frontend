import { Ban, CheckCircle2, Clock, Lock, ShieldCheck, User as UserIcon, type LucideIcon } from "lucide-react";
import { StatusPill, type Tone } from "@/components/ui/status-badge";
import type { Role, UserStatus } from "@/lib/types";

export function RoleBadge({ role, className }: { role: Role; className?: string }) {
  const admin = role === "ADMIN";
  return (
    <StatusPill tone={admin ? "brand" : "neutral"} icon={admin ? ShieldCheck : UserIcon} className={className}>
      {admin ? "Administrator" : "User"}
    </StatusPill>
  );
}

const STATUS: Record<UserStatus, { label: string; tone: Tone; icon: LucideIcon }> = {
  active: { label: "Active", tone: "success", icon: CheckCircle2 },
  disabled: { label: "Disabled", tone: "neutral", icon: Ban },
  locked: { label: "Locked", tone: "warning", icon: Lock },
  expired: { label: "Expired", tone: "warning", icon: Clock },
};

export function UserStatusBadge({ status }: { status: UserStatus }) {
  const { label, tone, icon } = STATUS[status];
  return (
    <StatusPill tone={tone} icon={icon}>
      {label}
    </StatusPill>
  );
}
