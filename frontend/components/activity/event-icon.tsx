import { actionMeta } from "@/lib/audit-format";
import { cn } from "@/lib/utils";

/** Round icon for an audit action (red when the action failed). */
export function EventIcon({ action, success }: { action: string; success: boolean }) {
  const { icon: Icon, label } = actionMeta(action);
  return (
    <span
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-full",
        success ? "bg-accent text-accent-foreground" : "bg-danger-bg text-danger",
      )}
      title={label}
    >
      <Icon className="size-4" aria-hidden="true" />
    </span>
  );
}
