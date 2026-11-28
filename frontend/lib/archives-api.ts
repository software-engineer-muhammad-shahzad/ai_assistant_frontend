/** Monthly archives of chat history and the activity log (administrators only). */
import { API_URL, ApiError, jsonBody, readErrorDetail, request } from "./api";
import type { AuditEvent, Page } from "./types";

export type ArchiveType = "chats" | "audit";
export type ArchiveStatus = "ready" | "archived" | "verified" | "deleted";

export interface ArchiveRow {
  type: ArchiveType;
  month: string; // 2026-09
  label: string; // September 2026
  records: number; // chats or activity records
  messages: number; // messages in those chats (0 for the activity log)
  size_bytes: number | null;
  status: ArchiveStatus;
  verify_error: string | null;
  created_at: string | null;
  created_by: string | null;
  verified_at: string | null;
  deleted_at: string | null;
  file: string | null;
  ready_since: string | null;
  days_waiting: number | null;
}

export interface ArchiveReminder {
  type: ArchiveType;
  month: string;
  label: string;
  records: number;
  ready_since: string;
  days_waiting: number;
  strong: boolean;
}

export interface ArchivedSource {
  file_name: string | null;
  page_number: number | null;
}

export interface ArchivedMessage {
  message_id: number;
  role: "user" | "assistant";
  content: string;
  search_query: string | null;
  sources: ArchivedSource[];
  followups: string[];
  created_at: string;
}

export interface ArchivedChatHit {
  month: string;
  session_id: number;
  title: string;
  created_at: string;
  updated_at: string;
  questions: number;
  user: { employee_no: string; full_name: string; department: string | null };
}

export interface ArchivedChat extends Omit<ArchivedChatHit, "questions"> {
  messages: ArchivedMessage[];
}

export type ArchivedAuditHit = AuditEvent & { month: string };

export interface ArchiveSearch {
  type: ArchiveType;
  user?: string;
  action?: string;
  date_from?: string;
  date_to?: string;
  page?: number;
  page_size?: number;
}

export type ArchiveSearchResult<T> = Page<T> & { truncated: boolean };

const path = (type: ArchiveType, month: string, step: string) => `/admin/archives/${type}/${month}/${step}`;

export const listArchives = () =>
  request<{ items: ArchiveRow[]; keep_months: Record<ArchiveType, number> }>("/admin/archives");

export const getArchiveReminders = () => request<{ items: ArchiveReminder[] }>("/admin/archives/reminder");

/** Writes the month to its file and verifies it. Deletes nothing. Can take a while for a big month. */
export const archiveMonth = (type: ArchiveType, month: string) =>
  request<ArchiveRow>(path(type, month, "archive"), jsonBody("POST", {}), 30 * 60_000);

export const verifyMonth = (type: ArchiveType, month: string) =>
  request<ArchiveRow>(path(type, month, "verify"), jsonBody("POST", {}), 30 * 60_000);

export const deleteMonth = (type: ArchiveType, month: string) =>
  request<ArchiveRow>(path(type, month, "delete"), jsonBody("POST", {}), 30 * 60_000);

export function searchArchives<T>(f: ArchiveSearch) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v !== undefined && v !== "") q.set(k, String(v));
  return request<ArchiveSearchResult<T>>(`/admin/archives/search?${q}`, undefined, 120_000);
}

export const viewArchivedChat = (month: string, sessionId: number) =>
  request<ArchivedChat>(`/admin/archives/view/${month}/${sessionId}`);

/** Downloads a file (needs the login cookie, so it uses fetch). "csv" opens in Excel; "download" is the .jsonl.gz. */
export async function downloadArchive(type: ArchiveType, month: string, kind: "csv" | "download"): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path(type, month, kind)}`, { credentials: "include" });
  } catch {
    throw new ApiError("Cannot reach the backend. Check that the API server is running.");
  }
  if (!res.ok) throw new ApiError(await readErrorDetail(res), res.status);
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = `${type === "chats" ? "chats" : "activity"}-${month}${kind === "csv" ? ".csv" : ".jsonl.gz"}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
