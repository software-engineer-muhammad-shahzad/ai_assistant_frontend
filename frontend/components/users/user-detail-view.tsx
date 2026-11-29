"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft, BookOpen, FolderUp, KeyRound, Lock, Pencil, ShieldOff, Unlock, UserCheck, UserX,
} from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { PageContainer } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState, ErrorNotice } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { StatusBadge } from "@/components/ui/status-badge";
import { useToast } from "@/components/ui/toast";
import { useLoad } from "@/hooks/use-load";
import { useKeepPageInRange, useUrlList } from "@/hooks/use-url-list";
import {
  disableUser, enableUser, getUser, getUserDocuments, listDepartments, listGrants,
  resetUserPassword, revokeGrant, unlockUser,
} from "@/lib/auth-api";
import type { DocStatus, PermissionGrant } from "@/lib/types";
import { cn, formatDateTime } from "@/lib/utils";
import { ActivityTimeline } from "./activity-timeline";
import { RoleBadge, UserStatusBadge } from "./badges";
import { EditUserDialog } from "./edit-user-dialog";
import { GrantDialog } from "./grant-dialog";
import { TempPasswordDialog } from "./temp-password-dialog";

type Action = "reset" | "disable" | "enable" | "unlock";

const GRANT_STATE: Record<PermissionGrant["state"], { label: string; className: string }> = {
  active: { label: "Active", className: "bg-success-bg text-success" },
  upcoming: { label: "Starts later", className: "bg-info-bg text-info" },
  expired: { label: "Ended", className: "bg-surface-muted text-muted-foreground" },
  revoked: { label: "Revoked", className: "bg-danger-bg text-danger" },
};

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm">{children}</dd>
    </div>
  );
}

function DocumentsTab({ userId }: { userId: number }) {
  const url = useUrlList();
  const { page, pageSize } = url;
  const docs = useLoad(() => getUserDocuments(userId, page, pageSize), `docs-${userId}-${page}-${pageSize}`);
  useKeepPageInRange(docs, page, pageSize, url.setPage);
  if (docs.error) return <ErrorNotice title="Could not load the documents" message={docs.error} />;
  if (!docs.data || (docs.data.items.length === 0 && docs.data.total > 0))
    return <p className="p-6 text-sm text-muted-foreground" role="status">Loading…</p>;
  if (docs.data.total === 0)
    return <EmptyState icon={FolderUp} title="No documents" description="This user has no uploads at the moment." />;
  return (
    <>
      <div className={cn("overflow-x-auto", docs.switching && "opacity-60")} aria-busy={docs.switching}>
        <table className="w-full min-w-[600px] text-sm">
          <caption className="sr-only">Documents of this user</caption>
          <thead>
            <tr className="border-b border-border bg-surface-muted text-left text-muted-foreground">
              <th scope="col" className="px-4 py-2.5 font-medium">File</th>
              <th scope="col" className="px-4 py-2.5 font-medium">Status</th>
              <th scope="col" className="px-4 py-2.5 font-medium">Uploaded</th>
              <th scope="col" className="px-4 py-2.5 font-medium">Expires</th>
            </tr>
          </thead>
          <tbody>
            {docs.data.items.map((d) => {
              const status = d.status.toLowerCase() as DocStatus;
              return (
                <tr key={d.doc_id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-medium break-words">{d.file_name}</td>
                  <td className="px-4 py-3"><StatusBadge status={status} /></td>
                  <td className="whitespace-nowrap px-4 py-3">{formatDateTime(d.uploaded_at)}</td>
                  <td className="whitespace-nowrap px-4 py-3">{formatDateTime(d.expires_at)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pagination
        label="Pages of the documents"
        page={page}
        pageSize={pageSize}
        total={docs.data.total}
        loading={docs.switching}
        onPage={url.setPage}
        onPageSize={url.setPageSize}
      />
    </>
  );
}

export function UserDetailView() {
  const params = useParams<{ id: string }>();
  const userId = Number(params.id);
  const { user: me } = useAuth();
  const toast = useToast();

  const detail = useLoad(() => getUser(userId), `user-${userId}`);
  const departments = useLoad(listDepartments, "departments");
  const access = useUrlList("access_");
  const grants = useLoad(
    () => listGrants(userId, access.page, access.pageSize),
    `grants-${userId}-${access.page}-${access.pageSize}`,
  );
  useKeepPageInRange(grants, access.page, access.pageSize, access.setPage);

  // The open tab is in the address; each tab starts on its first page.
  const url = useUrlList();
  const tab: "activity" | "documents" = url.get("tab") === "documents" ? "documents" : "activity";
  const setTab = (t: "activity" | "documents") => {
    if (t !== tab) url.set({ tab: t === "documents" ? t : "", size: "" });
  };
  const [editing, setEditing] = useState(false);
  const [granting, setGranting] = useState(false);
  const [action, setAction] = useState<Action | null>(null);
  const [revoking, setRevoking] = useState<PermissionGrant | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [tempPassword, setTempPassword] = useState<string | null>(null);

  if (!Number.isInteger(userId))
    return <PageContainer><ErrorNotice title="Unknown user" message="This address is not a valid user." /></PageContainer>;

  if (detail.error && !detail.data)
    return (
      <PageContainer>
        <ErrorNotice
          title="Could not load this user"
          message={detail.error}
          action={<Button asChild variant="secondary" size="sm"><Link href="/users">Back to users</Link></Button>}
        />
      </PageContainer>
    );

  if (!detail.data)
    return (
      <PageContainer>
        <Card className="space-y-3 p-5" aria-busy="true" aria-label="Loading user">
          <Skeleton className="h-8 w-64" /><Skeleton className="h-24" />
        </Card>
      </PageContainer>
    );

  const u = detail.data.user;
  const isSelf = me?.user_id === u.user_id;
  const refreshAll = () => { detail.reload(); grants.reload(); };

  async function runAction() {
    if (!action) return;
    setBusy(true);
    setActionError(null);
    try {
      if (action === "reset") {
        const res = await resetUserPassword(userId);
        setTempPassword(res.temporary_password ?? null);
        toast.success("Password reset. The user must change it at the next login.");
      } else if (action === "disable") {
        await disableUser(userId);
        toast.success("User disabled.");
      } else if (action === "enable") {
        await enableUser(userId);
        toast.success("User enabled.");
      } else {
        await unlockUser(userId);
        toast.success("User unlocked.");
      }
      setAction(null);
      refreshAll();
    } catch (e) {
      // The server explains rules such as "last administrator" or "own role".
      setActionError(e instanceof Error ? e.message : "The action failed.");
    } finally {
      setBusy(false);
    }
  }

  async function runRevoke() {
    if (!revoking) return;
    setBusy(true);
    setActionError(null);
    try {
      await revokeGrant(revoking.grant_id);
      toast.success("Knowledge base access revoked.");
      setRevoking(null);
      refreshAll();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Could not revoke.");
    } finally {
      setBusy(false);
    }
  }

  const ACTION_TEXT: Record<Action, { title: string; text: string; label: string; danger?: boolean }> = {
    reset: { title: "Reset password?", text: `A new temporary password is created for ${u.full_name}. They are logged out everywhere and must choose a new password at the next login.`, label: "Reset password" },
    disable: { title: "Disable this user?", text: `${u.full_name} can no longer log in, and any open session stops at once.`, label: "Disable", danger: true },
    enable: { title: "Enable this user?", text: `${u.full_name} will be able to log in again.`, label: "Enable" },
    unlock: { title: "Unlock this account?", text: `${u.full_name} can try to log in again right away.`, label: "Unlock" },
  };

  const visibleGrants = grants.data?.items ?? [];

  return (
    <PageContainer>
      <Link href="/users" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" /> All users
      </Link>

      {/* Profile */}
      <Card className="mb-6 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">{u.full_name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <RoleBadge role={u.role} />
              <UserStatusBadge status={u.status} />
              {u.must_change_password && (
                <span className="rounded-full bg-warning-bg px-2.5 py-0.5 text-xs font-medium text-warning">
                  Must change password
                </span>
              )}
            </div>
          </div>
          <Button variant="secondary" onClick={() => setEditing(true)}>
            <Pencil /> Edit
          </Button>
        </div>

        <dl className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Detail label="Employee number">{u.employee_no}</Detail>
          <Detail label="Department">{u.department ?? "—"}</Detail>
          <Detail label="Designation">{u.designation}</Detail>
          <Detail label="Last login">{u.last_login_at ? formatDateTime(u.last_login_at) : "Never"}</Detail>
          <Detail label="Questions asked">{detail.data.question_count}</Detail>
          <Detail label="Current uploads">{detail.data.upload_count}</Detail>
          <Detail label="Account expires">{u.account_expires_at ? formatDateTime(u.account_expires_at) : "Never"}</Detail>
          <Detail label="Created">{formatDateTime(u.created_at)}</Detail>
          {u.locked_until && <Detail label="Locked until">{formatDateTime(u.locked_until)}</Detail>}
          {u.notes && <div className="sm:col-span-2 lg:col-span-4"><Detail label="Notes">{u.notes}</Detail></div>}
        </dl>

        <div className="mt-5 flex flex-wrap gap-2 border-t border-border pt-4">
          <Button variant="secondary" onClick={() => { setActionError(null); setAction("reset"); }}>
            <KeyRound /> Reset password
          </Button>
          {u.is_active ? (
            <Button variant="secondary" className="text-danger" onClick={() => { setActionError(null); setAction("disable"); }}>
              <UserX /> Disable
            </Button>
          ) : (
            <Button variant="secondary" onClick={() => { setActionError(null); setAction("enable"); }}>
              <UserCheck /> Enable
            </Button>
          )}
          {u.status === "locked" && (
            <Button variant="secondary" onClick={() => { setActionError(null); setAction("unlock"); }}>
              <Unlock /> Unlock
            </Button>
          )}
        </div>
        {isSelf && <p className="mt-3 text-xs text-muted-foreground">This is your own account. You cannot remove your own admin role.</p>}
      </Card>

      {/* Temporary permission */}
      <Card className="mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 font-semibold"><BookOpen className="size-4" aria-hidden="true" /> Manage Knowledge Base</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {u.role === "ADMIN"
                ? "Administrators always have this permission."
                : "Lets this user upload, replace, re-index and delete knowledge base documents for a limited time."}
            </p>
          </div>
          {u.role !== "ADMIN" && (
            <Button onClick={() => setGranting(true)} disabled={!u.is_active}>
              <Lock /> Grant access
            </Button>
          )}
        </div>
        {u.role !== "ADMIN" &&
          (visibleGrants.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted-foreground">No temporary access has been granted.</p>
          ) : (
            <ul className="divide-y divide-border">
              {visibleGrants.map((g) => {
                const st = GRANT_STATE[g.state];
                return (
                  <li key={g.grant_id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="text-sm">
                        <span className={cn("mr-2 rounded-full px-2 py-0.5 text-xs font-medium", st.className)}>{st.label}</span>
                        {formatDateTime(g.valid_from)} → {formatDateTime(g.valid_until)}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {g.reason ? `${g.reason} · ` : ""}granted by {g.granted_by_name ?? "an administrator"}
                      </p>
                    </div>
                    {(g.state === "active" || g.state === "upcoming") && (
                      <Button variant="ghost" size="sm" className="text-danger hover:bg-danger-bg" onClick={() => { setActionError(null); setRevoking(g); }}>
                        <ShieldOff /> Revoke
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          ))}
        {u.role !== "ADMIN" && grants.data && grants.data.total > 0 && (
          <Pagination
            label="Pages of the access history"
            page={access.page}
            pageSize={access.pageSize}
            total={grants.data.total}
            loading={grants.switching}
            onPage={access.setPage}
            onPageSize={access.setPageSize}
          />
        )}
      </Card>

      {/* Activity / Documents */}
      <Card className="overflow-hidden">
        <div role="tablist" aria-label="User details" className="flex border-b border-border">
          {(["activity", "documents"] as const).map((t) => (
            <button
              key={t}
              role="tab"
              type="button"
              id={`tab-${t}`}
              aria-selected={tab === t}
              aria-controls={`panel-${t}`}
              onClick={() => setTab(t)}
              className={cn(
                "px-5 py-3 text-sm font-medium transition-colors",
                tab === t ? "border-b-2 border-primary text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t === "activity" ? "Activity" : "Documents"}
            </button>
          ))}
        </div>
        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
          {tab === "activity" ? <ActivityTimeline userId={userId} /> : <DocumentsTab userId={userId} />}
        </div>
      </Card>

      {editing && (
        <EditUserDialog
          user={u}
          departments={departments.data ?? []}
          onClose={() => setEditing(false)}
          onSaved={() => { setEditing(false); toast.success("Changes saved."); refreshAll(); }}
        />
      )}
      {granting && (
        <GrantDialog
          userId={userId}
          userName={u.full_name}
          onClose={() => setGranting(false)}
          onGranted={() => { setGranting(false); toast.success("Knowledge base access granted."); access.setPage(1); refreshAll(); }}
        />
      )}
      <ConfirmDialog
        open={action !== null}
        title={action ? ACTION_TEXT[action].title : ""}
        description={action ? ACTION_TEXT[action].text : ""}
        confirmLabel={action ? ACTION_TEXT[action].label : ""}
        danger={action ? ACTION_TEXT[action].danger : false}
        busy={busy}
        error={actionError}
        onCancel={() => setAction(null)}
        onConfirm={runAction}
      />
      <ConfirmDialog
        open={revoking !== null}
        title="Revoke this access?"
        description={`${u.full_name} loses knowledge base access immediately.`}
        confirmLabel="Revoke"
        danger
        busy={busy}
        error={actionError}
        onCancel={() => setRevoking(null)}
        onConfirm={runRevoke}
      />
      <TempPasswordDialog
        open={tempPassword !== null}
        title="Password reset"
        who={`${u.full_name} (${u.employee_no})`}
        password={tempPassword ?? ""}
        onClose={() => setTempPassword(null)}
      />
    </PageContainer>
  );
}
