export type FileKind = "pdf" | "docx" | "pptx" | "xlsx" | "csv" | "txt" | "image";
export type DocStatus = "ready" | "processing" | "failed" | "pending" | "archived";

export interface Source {
  id: string;
  file: string;
  page: number | null;
  quote: string;
}

export interface BreakdownItem {
  label: string;
  value: number;
  percent: number;
}

export interface DataResult {
  title: string;
  columns: { key: string; label: string; align?: "left" | "right" }[];
  rows: Record<string, string | number>[];
  breakdown: BreakdownItem[];
  breakdownLabel: string;
  recordCount: number;
}

/** One source of the "Search in" selection: all its documents, only some, or none. */
export interface SourcePart {
  mode: "all" | "selected" | "none";
  doc_ids: number[];
}

/** Exactly where the chatbot searches. The user's choice decides; nothing is guessed from the words. */
export interface SourceSelection {
  knowledge: SourcePart;
  my_uploads: SourcePart;
  /** The records database (Oracle 12c): coming soon. */
  records: boolean;
}

/** A new chat searches the whole knowledge base and all of the user's own documents. */
export const DEFAULT_SELECTION: SourceSelection = {
  knowledge: { mode: "all", doc_ids: [] },
  my_uploads: { mode: "all", doc_ids: [] },
  records: false,
};

export function selectionIsEmpty(s: SourceSelection): boolean {
  return s.knowledge.mode === "none" && s.my_uploads.mode === "none" && !s.records;
}

/** A different selection the words of a question point to ("Search only <file>?"): offered, never applied silently. */
export interface Suggestion {
  message: string;
  sources: SourceSelection;
}

export type DocTask = "summary" | "key_points" | "key_facts" | "quotes";

/** The file attached in a chat (one of the user's own uploads). */
export interface Attached {
  fileName: string;
  /** ready = can be asked about; reading = still being read (OCR); expired = removed after the retention days */
  state: "ready" | "reading" | "failed" | "expired";
  error?: string | null;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  sources?: Source[];
  data?: DataResult;
  attachments?: string[];
  /** Urdu / mixed question: the English query used for the search (shown under the question). */
  searchedAs?: string;
  /** Suggested follow-up questions (shown as chips under the sources). */
  followups?: string[];
  /** True for a message that reports a problem (backend down, model error). */
  error?: boolean;
  /** The exact selection used for this question, e.g. "Policies / SOPs / Regulations / Directives + My documents: gas_cert.pdf". */
  searchedIn?: string;
  /** "Search only <file>?" (shown under the question until answered). */
  suggestion?: Suggestion | null;
}

export interface Chat {
  id: string;
  title: string;
  updatedAt: string;
  messages: Message[];
  /** False for a chat that is only in the list: its messages are fetched when it is opened. */
  loaded: boolean;
  /** The file attached in this chat (saved with the chat). */
  attached?: Attached | null;
  /** The "Search in" selection of this chat (saved with it, restored when it is reopened). */
  sources?: SourceSelection;
}

export interface KnowledgeDoc {
  id: number; // doc_id in the database
  name: string;
  kind: FileKind;
  status: DocStatus;
  pages: number | null;
  chunks: number | null;
  uploadedAt: string | null;
  indexedAt: string | null;
  error?: string;
  /** False when the original file is not stored (uploads are removed after indexing). */
  canReindex: boolean;
}

/** Result of POST /documents/upload. */
export interface UploadResult {
  accepted: { file_name: string; size_bytes: number }[];
  rejected: { file_name: string; reason: string }[];
}


/* Shapes returned by the real backend health endpoints. */
export interface ApiHealth {
  status: string;
}
export interface DbHealth {
  /** Which database is active: "oracle" or "postgres" (DB_BACKEND). */
  backend: string;
  database: string;
  documents: number;
  chunks: number;
}
export interface OllamaHealth {
  ollama: string;
  embed_model: string;
  embedding_size: number;
}

/* ------------------------------------------------ login, users, activity */

export type Role = "ADMIN" | "USER";
export type UserStatus = "active" | "disabled" | "locked" | "expired";

export interface AuthUser {
  user_id: number;
  username: string;
  employee_no: string;
  first_name: string;
  last_name: string;
  full_name: string;
  department_id: number;
  department: string | null;
  designation: string;
  role: Role;
  is_active: boolean;
  status: UserStatus;
  must_change_password: boolean;
  password_changed_at: string | null;
  locked_until: string | null;
  account_expires_at: string | null;
  created_by: number | null;
  created_at: string | null;
  updated_at: string | null;
  last_login_at: string | null;
  notes: string | null;
}

export interface KnowledgeGrantInfo {
  grant_id: number;
  valid_from: string;
  valid_until: string;
}

/** Which speech features the server offers (mic / speaker buttons). */
export interface SpeechInfo {
  enabled: boolean;
  stt: boolean;
  tts: boolean;
  max_audio_seconds: number;
}

export interface MeResponse {
  user: AuthUser;
  speech?: SpeechInfo;
  can_manage_knowledge: boolean;
  knowledge_grant: KnowledgeGrantInfo | null;
}

export interface UserRow extends AuthUser {
  question_count: number;
  upload_count: number;
  knowledge_permission_until: string | null;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface Department {
  department_id: number;
  name: string;
  is_active: boolean;
  user_count: number | null;
}

export interface PermissionGrant {
  grant_id: number;
  user_id: number;
  permission: string;
  granted_by: number;
  granted_by_name: string | null;
  granted_at: string;
  valid_from: string;
  valid_until: string;
  reason: string | null;
  revoked_at: string | null;
  state: "active" | "upcoming" | "expired" | "revoked";
}

export interface AuditEvent {
  audit_id: number;
  event_time: string;
  user_id: number | null;
  username: string | null;
  full_name: string | null;
  department: string | null;
  user_role: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  success: boolean;
  details: Record<string, unknown> | null;
  ip_address: string | null;
  user_agent: string | null;
}

/** A document in GET /my/documents or GET /users/{id}/documents. */
export interface MyDocument {
  doc_id: number;
  file_name: string;
  file_type: string | null;
  status: string;
  page_count: number | null;
  chunk_count: number | null;
  error_message: string | null;
  uploaded_at: string | null;
  indexed_at: string | null;
  expires_at: string | null;
  /** UPLOADS = added in the My Uploads tab; CHAT = attached with the paperclip in a chat. */
  origin?: "UPLOADS" | "CHAT";
  /** The chat a chat attachment was first used in (null until a question was asked), and its title (null once deleted). */
  chat_session_id?: number | null;
  chat_title?: string | null;
}

/** GET /admin/storage: how much of the database size limit (Oracle Free: 12 GB) is used. */
export interface OracleStorageReport {
  backend: "oracle";
  used_bytes: number;
  used_mb: number;
  limit_gb: number;
  limit_mb: number;
  percent_used: number;
  remaining_mb: number;
  /** Usage above this percent raises the warning. */
  warn_percent: number;
  warning: boolean;
  breakdown: { key: string; label: string; bytes: number; mb: number; percent_of_used: number }[];
  other_tables: { name: string; mb: number }[];
  chunks: {
    count: number;
    avg_bytes_per_chunk: number | null;
    chunks_per_page: number | null;
    pages_indexed: number;
  };
  estimate: { more_chunks: number | null; more_pages: number | null };
}

/** GET /admin/storage with DB_BACKEND=postgres: no size limit, so the free disk space is what counts. */
export interface PostgresStorageReport {
  backend: "postgres";
  used_bytes: number;
  used_mb: number;
  /** Warning when less than this percent of the disk is free. */
  warn_free_percent: number;
  warning: boolean;
  disk:
    | { available: true; path: string; total_gb: number; free_gb: number; free_percent: number; used_percent: number }
    | { available: false; note: string | null };
  breakdown: { key: string; label: string; bytes: number; mb: number; percent_of_used: number }[];
  largest_tables: { name: string; mb: number }[];
  chunk_detail: { table_mb: number; vector_index_mb: number; keyword_index_mb: number };
  other_tables: { name: string; mb: number }[];
  chunks: { count: number; avg_bytes_per_chunk: number | null; chunks_per_page: number | null; pages_indexed: number };
  estimate: { more_chunks: number | null; more_pages: number | null };
}

export type StorageReport = OracleStorageReport | PostgresStorageReport;
