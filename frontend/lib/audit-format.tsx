import {
  Archive,
  HardDrive,
  Ban,
  BookOpen,
  FileMinus,
  FilePlus,
  FileText,
  KeyRound,
  LogIn,
  LogOut,
  Lock,
  MessageSquare,
  Mic,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Timer,
  Trash2,
  Unlock,
  UserCheck,
  UserCog,
  UserPlus,
  UserX,
  type LucideIcon,
} from "lucide-react";
import type { AuditEvent } from "./types";
import { formatDateTime } from "./utils";

export const ACTIONS = [
  "LOGIN", "LOGIN_FAILED", "ACCOUNT_LOCKED", "LOGOUT", "PASSWORD_CHANGED", "PASSWORD_RESET",
  "CHAT_QUESTION", "DOC_UPLOAD", "DOC_REPLACE", "DOC_DELETE", "DOC_REINDEX",
  "USER_CREATED", "USER_UPDATED", "ROLE_CHANGED", "USER_DISABLED", "USER_ENABLED", "USER_UNLOCKED",
  "PERMISSION_GRANTED", "PERMISSION_REVOKED", "PERMISSION_EXPIRED", "SPEECH_TRANSCRIBE", "STORAGE_WARNING",
  "ARCHIVE_CREATED", "ARCHIVE_VERIFIED", "ARCHIVE_FAILED", "ARCHIVE_DELETED",
] as const;

export const ACTION_META: Record<string, { label: string; icon: LucideIcon }> = {
  LOGIN: { label: "Logged in", icon: LogIn },
  LOGIN_FAILED: { label: "Failed login", icon: ShieldAlert },
  ACCOUNT_LOCKED: { label: "Account locked", icon: Lock },
  LOGOUT: { label: "Logged out", icon: LogOut },
  PASSWORD_CHANGED: { label: "Password changed", icon: KeyRound },
  PASSWORD_RESET: { label: "Password reset", icon: KeyRound },
  CHAT_QUESTION: { label: "Asked a question", icon: MessageSquare },
  DOC_UPLOAD: { label: "Uploaded a document", icon: FilePlus },
  DOC_REPLACE: { label: "Replaced a document", icon: FileText },
  DOC_DELETE: { label: "Deleted a document", icon: FileMinus },
  DOC_REINDEX: { label: "Re-indexed a document", icon: RefreshCw },
  USER_CREATED: { label: "User created", icon: UserPlus },
  USER_UPDATED: { label: "User updated", icon: UserCog },
  ROLE_CHANGED: { label: "Role changed", icon: ShieldCheck },
  USER_DISABLED: { label: "User disabled", icon: UserX },
  USER_ENABLED: { label: "User enabled", icon: UserCheck },
  USER_UNLOCKED: { label: "User unlocked", icon: Unlock },
  PERMISSION_GRANTED: { label: "Knowledge access granted", icon: BookOpen },
  PERMISSION_REVOKED: { label: "Knowledge access revoked", icon: ShieldOff },
  PERMISSION_EXPIRED: { label: "Knowledge access expired", icon: Timer },
  SPEECH_TRANSCRIBE: { label: "Voice question", icon: Mic },
  STORAGE_WARNING: { label: "Database storage warning", icon: HardDrive },
  ARCHIVE_CREATED: { label: "Archive created", icon: Archive },
  ARCHIVE_VERIFIED: { label: "Archive verified", icon: ShieldCheck },
  ARCHIVE_FAILED: { label: "Archive failed", icon: ShieldAlert },
  ARCHIVE_DELETED: { label: "Archived month deleted from database", icon: Trash2 },
};

export function actionMeta(action: string) {
  return ACTION_META[action] ?? { label: action, icon: Ban };
}

const text = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));

/** One short line that explains an audit event. */
export function describeEvent(e: AuditEvent): string {
  const d = (e.details ?? {}) as Record<string, unknown>;
  switch (e.action) {
    case "CHAT_QUESTION": {
      // The log only keeps a reference to the question: the text is added by the backend when it can still be found.
      const sources = typeof d.source_count === "number" ? d.source_count : Array.isArray(d.sources) ? d.sources.length : 0;
      const tail = d.error ? ` — ${text(d.error)}` : ` (${sources} source${sources === 1 ? "" : "s"}, ${text(d.response_ms)} ms)`;
      const question = d.question ? text(d.question) : `(question text no longer available${d.question_length ? `, ${text(d.question_length)} characters` : ""})`;
      return `${question}${tail}`;
    }
    case "ARCHIVE_CREATED":
    case "ARCHIVE_VERIFIED":
    case "ARCHIVE_DELETED": {
      const counts = `${text(d.records)} ${d.type === "chats" ? "chats" : "records"}`;
      return `${text(d.type) === "chats" ? "Chats" : "Activity"} ${text(d.month)}: ${counts} (${text(d.file)})`;
    }
    case "ARCHIVE_FAILED": {
      return `${text(d.type) === "chats" ? "Chats" : "Activity"} ${text(d.month)}: ${text(d.reason)}`;
    }
    case "DOC_UPLOAD":
    case "DOC_REPLACE":
    case "DOC_DELETE":
    case "DOC_REINDEX":
      return [text(d.file_name), text(d.source_type) && `(${text(d.source_type)})`, d.reason && `— ${text(d.reason)}`]
        .filter(Boolean)
        .join(" ");
    case "LOGIN_FAILED":
      return `Reason: ${text(d.reason).replaceAll("_", " ")}`;
    case "LOGIN":
      return d.password_change_required ? "Must change password" : "";
    case "ROLE_CHANGED":
      return `${text(d.from)} → ${text(d.to)}`;
    case "USER_UPDATED":
      return Array.isArray(d.fields) ? `Changed: ${d.fields.join(", ")}` : "";
    case "PERMISSION_GRANTED":
      return `Until ${formatDateTime(text(d.valid_until))}${d.reason ? ` — ${text(d.reason)}` : ""}`;
    case "SPEECH_TRANSCRIBE":
      return `${text(d.duration_seconds)} s of audio, transcribed in ${text(d.processing_seconds)} s (language ${text(d.language)}${d.detected_language && d.detected_language !== d.language ? `, heard as ${text(d.detected_language)}` : ""})`;
    case "STORAGE_WARNING":
      return d.backend === "postgres"
        ? `Only ${text(d.disk_free_percent)}% of the disk (${text(d.disk_free_gb)} GB) is free; warning below ${text(d.warn_free_percent)}% (database ${text(d.used_mb)} MB)`
        : `${text(d.percent_used)}% of ${text(d.limit_gb)} GB used (${text(d.used_mb)} MB); warning level ${text(d.warn_percent)}%`;
    case "PERMISSION_EXPIRED":
      return `Ended ${formatDateTime(text(d.valid_until))}`;
    case "PASSWORD_CHANGED":
      return d.reason ? `Failed: ${text(d.reason).replaceAll("_", " ")}` : "";
    default:
      return e.target_type && e.target_id ? `${e.target_type} ${e.target_id}` : "";
  }
}
