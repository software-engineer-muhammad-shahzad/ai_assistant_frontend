import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { parseDate } from "./format";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** The message the backend stores when a full disk stopped an upload (backend/storage/errors.py). */
export function isStorageFullMessage(message: string | null | undefined): boolean {
  return !!message && /no free disk space left/i.test(message);
}

/** Whole days left until an ISO date (never below 0). */
export function daysUntil(iso: string): number {
  const ms = parseDate(iso).getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / 86_400_000));
}

export const uid = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
