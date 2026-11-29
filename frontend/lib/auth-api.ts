/** Login, users, departments, permissions and audit calls (backend Phase 2b). */
import { API_URL, ApiError, jsonBody, readErrorDetail, request } from "./api";
import { dateInputValue } from "./format";
import type {
  AuditEvent,
  AuthUser,
  Department,
  MeResponse,
  MyDocument,
  Page,
  PermissionGrant,
  Role,
  UserRow,
  UserStatus,
} from "./types";

/* ------------------------------------------------------------------ session */

/** GET /auth/me. Throws ApiError: 401 = not logged in, 403 = password change required. */
export const getMe = () => request<MeResponse>("/auth/me");

export type LoginResult =
  | { password_change_required: true; message: string; user: { username: string; full_name: string } }
  | { password_change_required: false; user: AuthUser };

export const login = (username: string, password: string) =>
  request<LoginResult>("/auth/login", jsonBody("POST", { username, password }));

export const logout = () => request<{ logged_out: boolean }>("/auth/logout", { method: "POST" });

export const changePassword = (current_password: string, new_password: string) =>
  request<{ changed: boolean }>(
    "/auth/change-password",
    jsonBody("POST", { current_password, new_password }),
  );

/* -------------------------------------------------------------------- users */

export interface UserFilters {
  search?: string;
  department_id?: number;
  role?: Role;
  status?: UserStatus;
  page?: number;
  page_size?: number;
}

function query(params: Record<string, string | number | undefined | null>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
  }
  const text = q.toString();
  return text ? `?${text}` : "";
}

export const listUsers = (f: UserFilters) =>
  request<Page<UserRow>>(`/users${query({ ...f })}`);

export const getUser = (id: number) =>
  request<{
    user: AuthUser;
    question_count: number;
    upload_count: number;
    active_permission: PermissionGrant | null;
  }>(`/users/${id}`);

export interface CreateUserInput {
  employee_no: string;
  first_name: string;
  last_name: string;
  department_id: number;
  designation: string;
  role: Role;
  password: string;
  account_expires_at?: string | null;
  notes?: string | null;
}

export const createUser = (input: CreateUserInput) =>
  request<{ user: AuthUser }>("/users", jsonBody("POST", input));

export interface UpdateUserInput {
  first_name?: string;
  last_name?: string;
  department_id?: number;
  designation?: string;
  role?: Role;
  account_expires_at?: string | null;
  notes?: string | null;
}

export const updateUser = (id: number, input: UpdateUserInput) =>
  request<{ user: AuthUser }>(`/users/${id}`, jsonBody("PATCH", input));

export const resetUserPassword = (id: number, password?: string) =>
  request<{ reset: boolean; user: AuthUser; temporary_password?: string }>(
    `/users/${id}/reset-password`,
    jsonBody("POST", password ? { password } : {}),
  );

export const disableUser = (id: number) =>
  request<{ user: AuthUser }>(`/users/${id}/disable`, { method: "POST" });
export const enableUser = (id: number) =>
  request<{ user: AuthUser }>(`/users/${id}/enable`, { method: "POST" });
export const unlockUser = (id: number) =>
  request<{ user: AuthUser }>(`/users/${id}/unlock`, { method: "POST" });

export const getUserActivity = (id: number, page: number, page_size: number) =>
  request<Page<AuditEvent>>(`/users/${id}/activity${query({ page, page_size })}`);

export const getUserDocuments = (id: number, page: number, page_size: number) =>
  request<Page<MyDocument>>(`/users/${id}/documents${query({ page, page_size })}`);

/* -------------------------------------------------- temporary permission */

export const listGrants = (userId: number, page: number, page_size: number) =>
  request<Page<PermissionGrant>>(`/users/${userId}/permissions${query({ page, page_size })}`);

export const grantKnowledgeAccess = (
  userId: number,
  input: { valid_from: string; valid_until: string; reason: string | null },
) => request<{ grant: PermissionGrant }>(`/users/${userId}/permissions`, jsonBody("POST", input));

export const revokeGrant = (grantId: number) =>
  request<{ grant: PermissionGrant }>(`/permissions/${grantId}/revoke`, { method: "POST" });

/* -------------------------------------------------------------- departments */

export const listDepartments = () => request<Department[]>("/departments");
export const createDepartment = (name: string) =>
  request<Department>("/departments", jsonBody("POST", { name }));
export const updateDepartment = (id: number, input: { name?: string; is_active?: boolean }) =>
  request<Department>(`/departments/${id}`, jsonBody("PATCH", input));

/* -------------------------------------------------------------------- audit */

export interface AuditFilters {
  user?: string;
  department_id?: number;
  action?: string;
  date_from?: string;
  date_to?: string;
  page?: number;
  page_size?: number;
}

export const listAudit = (f: AuditFilters) => request<Page<AuditEvent>>(`/audit${query({ ...f })}`);

/** Downloads the CSV with the same filters (needs the login cookie, so it uses fetch). */
export async function exportAuditCsv(f: AuditFilters): Promise<void> {
  const { page: _p, page_size: _s, ...filters } = f;
  void _p;
  void _s;
  let res: Response;
  try {
    res = await fetch(`${API_URL}/audit/export${query(filters)}`, { credentials: "include" });
  } catch {
    throw new ApiError("Cannot reach the backend. Check that the API server is running.");
  }
  if (!res.ok) throw new ApiError(await readErrorDetail(res), res.status);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `audit_${dateInputValue(new Date().toISOString())}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
