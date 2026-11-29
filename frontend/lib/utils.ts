import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const dateFmt = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

export function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return dateFmt.format(new Date(iso));
}

const dateTimeFmt = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  return dateTimeFmt.format(new Date(iso));
}

const AGE_GROUPS = ["Today", "Yesterday", "Last 7 days", "Older"] as const;

/** Items grouped by the local calendar day of their date; empty groups are left out, the order inside is kept. */
export function groupByAge<T>(items: T[], date: (item: T) => string, now = new Date()) {
  const dayStart = (daysAgo: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo).getTime();
  const limits = [dayStart(0), dayStart(1), dayStart(7)];
  const groups = AGE_GROUPS.map((label) => ({ label, items: [] as T[] }));
  for (const item of items) {
    const time = new Date(date(item)).getTime();
    const index = limits.findIndex((limit) => time >= limit);
    groups[index === -1 ? limits.length : index].items.push(item);
  }
  return groups.filter((g) => g.items.length > 0);
}

/** The message the backend stores when a full disk stopped an upload (backend/storage/errors.py). */
export function isStorageFullMessage(message: string | null | undefined): boolean {
  return !!message && /no free disk space left/i.test(message);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Whole days left until an ISO date (never below 0). */
export function daysUntil(iso: string): number {
  const ms = new Date(iso).getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / 86_400_000));
}

export const uid = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
