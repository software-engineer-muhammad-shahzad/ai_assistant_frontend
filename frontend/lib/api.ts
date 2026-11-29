/**
 * API layer.
 *
 * - Health, Knowledge Base (documents), Chat answers and saved Chat history call the REAL backend.
 */
import type {
  ApiHealth,
  Attached,
  Chat,
  DocTask,
  SourceSelection,
  Suggestion,
  DbHealth,
  DocStatus,
  FileKind,
  KnowledgeDoc,
  MyDocument,
  OllamaHealth,
  Source,
  StorageReport,
  UploadResult,
  DocumentSummary,
  Page,
} from "./types";

export const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api"
).replace(/\/$/, "");

/* ------------------------------------------------------------ real calls */

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

/**
 * The login system registers these. A 401 anywhere means "not logged in (any
 * more)"; a 403 about MANAGE_KNOWLEDGE means the temporary permission ended.
 */
interface AuthHandlers {
  onUnauthorized: () => void;
  onPermissionLost: () => void;
}
let authHandlers: AuthHandlers | null = null;
export function setAuthHandlers(handlers: AuthHandlers | null) {
  authHandlers = handlers;
}

/** Login and "who am I" answer 401 as a normal result, so they do not log out. */
const NO_AUTO_LOGOUT = ["/auth/login", "/auth/me"];

export function checkSession(path: string, status: number, message: string) {
  if (status === 401 && !NO_AUTO_LOGOUT.includes(path)) authHandlers?.onUnauthorized();
  if (status === 403 && message.includes("MANAGE_KNOWLEDGE")) authHandlers?.onPermissionLost();
}

export async function request<T>(
  path: string,
  init?: RequestInit,
  timeoutMs = 15_000,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      credentials: "include", // send the login cookie
      cache: "no-store",
      signal: init?.signal ?? AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new ApiError(
      "Cannot reach the backend. Check that the API server is running.",
    );
  }
  if (!res.ok) {
    const message = await readErrorDetail(res);
    checkSession(path, res.status, message);
    throw new ApiError(message, res.status);
  }
  if (res.status === 204) return undefined as T; // "deleted": no body
  return res.json() as Promise<T>;
}

/** JSON body helper for POST / PATCH / PUT. */
export function jsonBody(method: "POST" | "PATCH" | "PUT", data: unknown): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) };
}

/** The "detail" message FastAPI puts in error responses. */
export async function readErrorDetail(res: Response): Promise<string> {
  let detail = res.statusText;
  try {
    const body = await res.json();
    if (typeof body?.detail === "string") detail = body.detail;
    else if (Array.isArray(body?.detail))
      detail = body.detail.map((d: { msg?: string }) => d.msg).join("; ");
  } catch {
    /* body was not JSON */
  }
  return detail;
}

export const getApiHealth = () => request<ApiHealth>("/health");
export const getDbHealth = () => request<DbHealth>("/health/db");
export const getOllamaHealth = () => request<OllamaHealth>("/health/ollama");

/** ADMIN only: database size, breakdown by table and an estimate of how many more pages fit. */
export const getStorageReport = () => request<StorageReport>("/admin/storage");

/* ------------------------------------------- knowledge base (real backend) */

/** What the knowledge base accepts. The backend enforces the same rules. */
export const KNOWLEDGE_FILE_TYPES = [
  "pdf", "docx", "pptx", "xlsx", "csv", "txt", "jpg", "jpeg", "png", "tif", "tiff",
];
export const KNOWLEDGE_ACCEPT = KNOWLEDGE_FILE_TYPES.map((t) => `.${t}`).join(",");
export const MAX_UPLOAD_MB = Number(process.env.NEXT_PUBLIC_MAX_UPLOAD_MB ?? 50);

/** One row of GET /documents. */
interface ApiDocument {
  doc_id: number;
  file_name: string;
  file_type: string | null;
  source_type: string;
  status: string;
  page_count: number | null;
  chunk_count: number | null;
  error_message: string | null;
  uploaded_at: string | null;
  indexed_at: string | null;
  can_reindex?: boolean;
}

const DOC_STATUSES: DocStatus[] = ["ready", "processing", "failed", "pending", "archived"];

function kindFromType(type: string | null): FileKind {
  switch ((type ?? "").toLowerCase()) {
    case "pdf": return "pdf";
    case "docx": return "docx";
    case "pptx": return "pptx";
    case "xlsx": return "xlsx";
    case "csv": return "csv";
    case "txt": return "txt";
    default: return "image";
  }
}

function toKnowledgeDoc(d: ApiDocument): KnowledgeDoc {
  const status = d.status.toLowerCase() as DocStatus;
  return {
    id: d.doc_id,
    name: d.file_name,
    kind: kindFromType(d.file_type),
    status: DOC_STATUSES.includes(status) ? status : "pending",
    pages: d.page_count,
    chunks: d.chunk_count,
    uploadedAt: d.uploaded_at,
    indexedAt: d.indexed_at,
    error: d.error_message ?? undefined,
    canReindex: d.can_reindex ?? false,
  };
}

export interface KnowledgeFilters {
  q?: string;
  status?: DocStatus | "";
  kind?: FileKind | "";
  page: number;
  pageSize: number;
}

/** GET /documents: one page of the knowledge base documents, newest first. */
export async function listKnowledgeDocs(f: KnowledgeFilters): Promise<Page<KnowledgeDoc>> {
  const query = new URLSearchParams({ source_type: "KNOWLEDGE", page: String(f.page), page_size: String(f.pageSize) });
  if (f.q) query.set("q", f.q);
  if (f.status) query.set("status", f.status);
  if (f.kind) query.set("kind", f.kind);
  const body = await request<Page<ApiDocument>>(`/documents?${query}`);
  return { ...body, items: body.items.map(toKnowledgeDoc) };
}

const watchQuery = (names: string[]) => {
  const query = new URLSearchParams(names.map((n) => ["watch", n])).toString();
  return query ? `?${query}` : "";
};

/** GET /documents/summary: totals of the whole knowledge base, and the state of the files in `watch`. */
export const getKnowledgeSummary = (watch: string[]) =>
  request<DocumentSummary>(`/documents/summary${watchQuery(watch)}`);

/** POST /documents/upload: files are saved now and indexed in the background. */
export function uploadDocuments(files: File[]): Promise<UploadResult> {
  const body = new FormData();
  files.forEach((f) => body.append("files", f));
  return request<UploadResult>("/documents/upload", { method: "POST", body }, 10 * 60_000);
}

/** POST /documents/{id}/reindex */
export function reindexDoc(id: number) {
  return request<{ queued: boolean }>(`/documents/${id}/reindex`, { method: "POST" });
}

/** DELETE /documents/{id} */
export function deleteKnowledgeDoc(id: number) {
  return request<{ deleted: boolean; file_removed: boolean }>(`/documents/${id}`, {
    method: "DELETE",
  });
}

/* ------------------------------------------------- chat (real, streaming) */

export interface ChatStreamHandlers {
  /** The saved chat this question belongs to (arrives first; new for the first question of a new chat). */
  onSession?: (session: { id: string; title: string; attached: Attached | null }) => void;
  /** Exactly where this question is searched (arrives right after the session). */
  onScope?: (scope: { label: string; suggestion: Suggestion | null }) => void;
  /** "Reading page 3 of 12…" while a whole document is processed. */
  onProgress?: (message: string) => void;
  /** The documents the answer is based on (arrives first). */
  onSources: (sources: Source[]) => void;
  /** A piece of the answer text. */
  onToken: (text: string) => void;
  /** Urdu / mixed question: the English query that was used for the search. */
  onQuery?: (english: string) => void;
  /** Suggested follow-up questions (arrive after the answer, before it ends). */
  onFollowups?: (questions: string[]) => void;
  /** The finished answer without the suggestions: it REPLACES the text that was streamed. */
  onFinalAnswer?: (text: string) => void;
}

/** One line of the POST /chat response (newline-delimited JSON). */
type ChatEvent =
  | { type: "session"; session_id: number; title: string; attached: ApiAttached | null }
  | { type: "scope"; label: string; suggestion: Suggestion | null }
  | { type: "progress"; message: string }
  | { type: "query"; english: string; language: string; translation_ms: number }
  | {
      type: "sources";
      sources: { file_name: string; page: number | null; similarity: number; text: string }[];
    }
  | { type: "token"; text: string }
  | { type: "final_answer"; text: string }
  | { type: "followups"; questions: string[] }
  | { type: "done" }
  | { type: "error"; message: string };

/**
 * POST /chat. `sessionId` is the saved chat to continue (null = start a new one). The conversation so far
 * is read from the saved chat by the backend. Calls the handlers while the answer streams in and resolves when
 * it is complete. Throws ApiError if the backend is down or reports an error,
 * and the browser's AbortError if `signal` is aborted (the Stop button).
 */
export interface ChatOptions {
  /** The "Search in" selection (checked by the backend on every question). */
  sources?: SourceSelection;
  /** A quick action on the attached document. */
  task?: DocTask;
  /** The file attached in this chat. */
  attachedFileName?: string;
}

export async function streamChat(
  message: string,
  sessionId: string | null,
  signal: AbortSignal,
  handlers: ChatStreamHandlers,
  options: ChatOptions = {},
): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message,
        session_id: sessionId === null ? null : Number(sessionId),
        sources: options.sources,
        task: options.task,
        attached_file_name: options.attachedFileName,
      }),
      credentials: "include",
      cache: "no-store",
      signal,
    });
  } catch (e) {
    if (signal.aborted) throw e;
    throw new ApiError("Cannot reach the backend. Check that the API server is running.");
  }
  if (!res.ok) {
    const message = await readErrorDetail(res);
    checkSession("/chat", res.status, message);
    throw new ApiError(message, res.status);
  }
  if (!res.body) throw new ApiError("The backend sent an empty response.");

  let finished = false;
  const handle = (line: string) => {
    if (!line.trim()) return;
    const event = JSON.parse(line) as ChatEvent;
    if (event.type === "session") {
      handlers.onSession?.({
        id: String(event.session_id),
        title: event.title,
        attached: toAttached(event.attached),
      });
    } else if (event.type === "scope") {
      handlers.onScope?.({ label: event.label, suggestion: event.suggestion ?? null });
    } else if (event.type === "progress") {
      handlers.onProgress?.(event.message);
    } else if (event.type === "sources") {
      handlers.onSources(event.sources.map(toSource));
    } else if (event.type === "query") {
      handlers.onQuery?.(event.english);
    } else if (event.type === "token") {
      handlers.onToken(event.text);
    } else if (event.type === "final_answer") {
      handlers.onFinalAnswer?.(event.text);
    } else if (event.type === "followups") {
      handlers.onFollowups?.(event.questions.filter((q) => typeof q === "string" && q.trim()));
    } else if (event.type === "done") {
      finished = true;
    } else if (event.type === "error") {
      throw new ApiError(event.message);
    }
  };

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline: number;
      while ((newline = buffer.indexOf("\n")) >= 0) {
        handle(buffer.slice(0, newline));
        buffer = buffer.slice(newline + 1);
      }
    }
    handle(buffer);
  } catch (e) {
    if (e instanceof ApiError || signal.aborted) throw e;
    throw new ApiError("The connection to the backend was lost while answering.");
  }
  if (!finished) {
    throw new ApiError("The connection to the backend was lost before the answer finished.");
  }
}

/* ------------------------------------------------- saved chats (per user) */

interface ApiSource {
  file_name: string;
  page: number | null;
  text: string;
}

const toSource = (s: ApiSource, i: number): Source => ({
  id: `s${i + 1}`,
  file: s.file_name,
  page: s.page,
  quote: s.text,
});

interface ApiChatSummary {
  id: number;
  title: string;
  updated_at: string;
}

interface ApiAttached {
  file_name: string;
  state: Attached["state"];
  error: string | null;
}

function toAttached(a: ApiAttached | null | undefined): Attached | null {
  return a ? { fileName: a.file_name, state: a.state, error: a.error } : null;
}

interface ApiChatMessage {
  searched_in: string | null;
  id: number;
  role: "user" | "assistant";
  content: string;
  search_query: string | null;
  sources: ApiSource[];
  followups: string[];
  created_at: string;
}

const toChat = (c: ApiChatSummary): Chat => ({
  id: String(c.id),
  title: c.title,
  updatedAt: c.updated_at,
  messages: [],
  loaded: false,
});

/** GET /chats: one page of the user's chats, most recently used first. */
export async function listChats(
  page = 1,
  pageSize = CHATS_PAGE_SIZE,
): Promise<{ chats: Chat[]; total: number }> {
  const body = await request<{ items: ApiChatSummary[]; total: number }>(
    `/chats?page=${page}&page_size=${pageSize}`,
  );
  return { chats: body.items.map(toChat), total: body.total };
}

export const CHATS_PAGE_SIZE = 20;

/** GET /chats/{id}: the chat with all its messages, sources and follow-up chips as they were. */
export async function getChat(id: string): Promise<Chat> {
  const body = await request<
    ApiChatSummary & { messages: ApiChatMessage[]; attached: ApiAttached | null; sources: SourceSelection }
  >(`/chats/${id}`);
  return {
    ...toChat(body),
    loaded: true,
    attached: toAttached(body.attached),
    sources: body.sources,
    messages: body.messages.map((m) => ({
      id: String(m.id),
      role: m.role,
      content: m.content,
      createdAt: m.created_at,
      searchedAs: m.search_query ?? undefined,
      sources: m.sources.length ? m.sources.map(toSource) : undefined,
      followups: m.followups.length ? m.followups : undefined,
      searchedIn: m.searched_in ?? undefined,
    })),
  };
}

/** PATCH /chats/{id} */
export async function renameChat(id: string, title: string): Promise<string> {
  const body = await request<ApiChatSummary>(`/chats/${id}`, jsonBody("PATCH", { title }));
  return body.title;
}

/** GET /chats/{id}/files: the attached files that are deleted together with the chat. */
export const getChatFiles = (id: string) => request<{ files: string[] }>(`/chats/${id}/files`);

/** DELETE /chats/{id} (the chat disappears from the list; its attached files are deleted too) */
export function deleteChat(id: string) {
  return request<void>(`/chats/${id}`, { method: "DELETE" });
}

export function fileKindFromName(name: string): FileKind {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf") return "pdf";
  if (ext === "docx" || ext === "doc") return "docx";
  if (ext === "pptx" || ext === "ppt") return "pptx";
  if (ext === "xlsx" || ext === "xls") return "xlsx";
  if (ext === "csv") return "csv";
  if (ext === "txt") return "txt";
  return "image";
}

/** POST /my/documents: one chat file (kept for UPLOAD_RETENTION_DAYS days). Returns the saved file name. */
export async function uploadFile(file: File): Promise<string> {
  const result = await uploadMyDocuments([file], "CHAT"); // marked "From chat" in My Uploads, expires after CHAT_ATTACHMENT_DAYS
  if (result.rejected.length > 0) throw new ApiError(result.rejected[0].reason);
  return result.accepted[0]?.file_name ?? file.name;
}

/** GET /my/documents/status: how far the reading (OCR / indexing) of an upload is. */
export const getUploadStatus = (fileName: string) =>
  request<{ doc_id: number; file_name: string; state: Attached["state"]; error: string | null }>(
    `/my/documents/status?file_name=${encodeURIComponent(fileName)}`,
  );

/** A document in the "Search in" panel. */
export interface Choice {
  doc_id: number;
  file_name: string;
  file_type: string | null;
  page_count: number | null;
  /** UPLOADS = My Uploads tab; CHAT = attached in a chat ("From chat"). */
  origin?: "UPLOADS" | "CHAT";
  expires_at?: string | null;
}

const choicePath = (path: string, q: string, page: number, pageSize: number) =>
  `/chat/sources/${path}?page=${page}&page_size=${pageSize}${q ? `&q=${encodeURIComponent(q)}` : ""}`;

/** GET /chat/sources/knowledge: the READY knowledge documents (search by name, paged). */
export const listKnowledgeChoices = (q: string, page: number, pageSize: number) =>
  request<{ items: Choice[]; total: number }>(choicePath("knowledge", q, page, pageSize));

/** GET /chat/sources/my-documents: only the user's own READY, not expired uploads. */
export const listMyChoices = (q: string, page: number, pageSize: number) =>
  request<{ items: Choice[]; total: number }>(choicePath("my-documents", q, page, pageSize));

/** PUT /chats/{id}/sources: save the selection of a saved chat. */
export const saveChatSources = (chatId: string, sources: SourceSelection) =>
  request<{ sources: SourceSelection }>(`/chats/${chatId}/sources`, jsonBody("PUT", sources));

/** PUT /chats/{id}/attachment: the file attached in a saved chat. */
export const attachFile = (chatId: string, fileName: string) =>
  request<{ attached: ApiAttached }>(`/chats/${chatId}/attachment`, jsonBody("PUT", { file_name: fileName }));

/** DELETE /chats/{id}/attachment (the upload itself stays in My Uploads). */
export const detachFile = (chatId: string) =>
  request<void>(`/chats/${chatId}/attachment`, { method: "DELETE" });

export const ACCEPTED_UPLOADS =
  ".pdf,.docx,.pptx,.xlsx,.csv,.jpg,.jpeg,.png";
export const UPLOAD_RETENTION_DAYS = 5;

/* ------------------------------------------- my documents (real backend) */


/** GET /my/documents: one page of your own files, newest first. */
export const listMyDocuments = (page: number, pageSize: number) =>
  request<Page<MyDocument>>(`/my/documents?page=${page}&page_size=${pageSize}`);

/** GET /my/documents/summary */
export const getMyDocumentsSummary = (watch: string[]) =>
  request<DocumentSummary>(`/my/documents/summary${watchQuery(watch)}`);

export function uploadMyDocuments(files: File[], origin: "UPLOADS" | "CHAT" = "UPLOADS"): Promise<UploadResult> {
  const body = new FormData();
  files.forEach((f) => body.append("files", f));
  return request<UploadResult>(`/my/documents?origin=${origin}`, { method: "POST", body }, 10 * 60_000);
}

/** PUT /my/documents/{id}: replace with a new version. */
export function replaceMyDocument(id: number, file: File) {
  const body = new FormData();
  body.append("file", file);
  return request<{ replaced: boolean; file_name: string }>(
    `/my/documents/${id}`,
    { method: "PUT", body },
    10 * 60_000,
  );
}

export const deleteMyDocument = (id: number) =>
  request<{ deleted: boolean }>(`/my/documents/${id}`, { method: "DELETE" });
