"use client";

import { useState } from "react";
import Link from "next/link";
import { Lock, Search, ShieldCheck, UserCheck, UserPlus, Users } from "lucide-react";
import { PageContainer, PageHeader } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { EmptyState, ErrorNotice } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { useLoad } from "@/hooks/use-load";
import { oneOf, useKeepPageInRange, useSearchBox, useUrlList } from "@/hooks/use-url-list";
import { listDepartments, listUsers } from "@/lib/auth-api";
import type { AuthUser, Role, UserStatus } from "@/lib/types";
import { cn, formatDate, formatDateTime } from "@/lib/utils";
import { RoleBadge, UserStatusBadge } from "./badges";
import { CreateUserDialog } from "./create-user-dialog";
import { TempPasswordDialog } from "./temp-password-dialog";

const ROLES = ["ADMIN", "USER"] as const;
const STATUSES = ["active", "disabled", "locked", "expired"] as const;

function StatCard({ label, value, icon: Icon }: { label: string; value: number | null; icon: typeof Users }) {
  return (
    <Card className="flex items-center gap-4 p-4">
      <div className="flex size-10 items-center justify-center rounded-md bg-accent text-accent-foreground">
        <Icon className="size-5" aria-hidden="true" />
      </div>
      <div>
        <p className="text-2xl font-semibold tabular-nums">{value === null ? "—" : value.toLocaleString()}</p>
        <p className="text-sm text-muted-foreground">{label}</p>
      </div>
    </Card>
  );
}

export function UsersView() {
  const url = useUrlList();
  const { page, pageSize } = url;
  const applied = url.get("search");
  const department = /^\d+$/.test(url.get("department")) ? url.get("department") : "";
  const role = oneOf<Role>(url.get("role"), ROLES);
  const status = oneOf<UserStatus>(url.get("status"), STATUSES);
  const [search, setSearch] = useSearchBox(applied, (text) => url.set({ search: text }, "replace"));
  const [createOpen, setCreateOpen] = useState(false);
  const [created, setCreated] = useState<{ user: AuthUser; password: string } | null>(null);

  const departments = useLoad(listDepartments, "departments");
  const list = useLoad(
    () =>
      listUsers({
        search: applied,
        department_id: department ? Number(department) : undefined,
        role: role || undefined,
        status: status || undefined,
        page,
        page_size: pageSize,
      }),
    JSON.stringify([applied, department, role, status, page, pageSize]),
  );
  useKeepPageInRange(list, page, pageSize, url.setPage);
  // Summary cards: one small request each (the smallest page; only the total is used).
  const totals = useLoad(async () => {
    const [all, active, admins, locked] = await Promise.all([
      listUsers({ page_size: 10 }),
      listUsers({ status: "active", page_size: 10 }),
      listUsers({ role: "ADMIN", page_size: 10 }),
      listUsers({ status: "locked", page_size: 10 }),
    ]);
    return { all: all.total, active: active.total, admins: admins.total, locked: locked.total };
  }, "totals");

  const filtersActive = Boolean(applied || department || role || status);
  function clearFilters() {
    setSearch("");
    url.set({ search: "", department: "", role: "", status: "" });
  }
  const reloadAll = () => { list.reload(); totals.reload(); };

  return (
    <PageContainer>
      <PageHeader
        title="Users"
        description="People who can log in, their roles and activity."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <UserPlus /> Add user
          </Button>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total users" value={totals.data?.all ?? null} icon={Users} />
        <StatCard label="Active" value={totals.data?.active ?? null} icon={UserCheck} />
        <StatCard label="Administrators" value={totals.data?.admins ?? null} icon={ShieldCheck} />
        <StatCard label="Locked" value={totals.data?.locked ?? null} icon={Lock} />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <label htmlFor="u-search" className="sr-only">Search users</label>
          <Input
            id="u-search"
            type="search"
            placeholder="Search name, employee number or designation…"
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="u-dept" className="sr-only">Filter by department</label>
          <Select id="u-dept" value={department} onChange={(e) => url.set({ department: e.target.value })}>
            <option value="">All departments</option>
            {(departments.data ?? []).map((d) => (
              <option key={d.department_id} value={d.department_id}>{d.name}</option>
            ))}
          </Select>
        </div>
        <div>
          <label htmlFor="u-role" className="sr-only">Filter by role</label>
          <Select id="u-role" value={role} onChange={(e) => url.set({ role: e.target.value })}>
            <option value="">All roles</option>
            <option value="ADMIN">Administrator</option>
            <option value="USER">User</option>
          </Select>
        </div>
        <div>
          <label htmlFor="u-status" className="sr-only">Filter by status</label>
          <Select id="u-status" value={status} onChange={(e) => url.set({ status: e.target.value })}>
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="disabled">Disabled</option>
            <option value="locked">Locked</option>
            <option value="expired">Expired</option>
          </Select>
        </div>
      </div>

      {list.error && (
        <ErrorNotice
          title="Could not load users"
          message={list.error}
          action={<Button variant="secondary" size="sm" onClick={list.reload}>Try again</Button>}
        />
      )}

      {!list.data && !list.error && (
        <Card className="space-y-3 p-4" aria-busy="true" aria-label="Loading users">
          {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-12" />)}
        </Card>
      )}

      {list.data && (
        <Card className="overflow-hidden">
          {list.data.items.length === 0 && list.data.total > 0 ? (
            <p className="p-6 text-sm text-muted-foreground" role="status">Loading…</p>
          ) : list.data.items.length === 0 ? (
            <EmptyState
              icon={Users}
              title={filtersActive ? "No users match your filters" : "No users yet"}
              description={filtersActive ? "Try a different search or clear the filters." : "Add the first user."}
              action={
                filtersActive ? (
                  <Button variant="secondary" size="sm" onClick={clearFilters}>Clear filters</Button>
                ) : (
                  <Button onClick={() => setCreateOpen(true)}><UserPlus /> Add user</Button>
                )
              }
            />
          ) : (
            <div className={cn("overflow-x-auto", list.switching && "opacity-60")} aria-busy={list.switching}>
              <table className="w-full min-w-[1100px] text-sm">
                <caption className="sr-only">Users</caption>
                <thead>
                  <tr className="border-b border-border bg-surface-muted text-left text-muted-foreground">
                    <th scope="col" className="px-4 py-2.5 font-medium">Name</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Employee no.</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Department</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Designation</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Role</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Status</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Last login</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-medium">Questions</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-medium">Uploads</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Temporary access</th>
                  </tr>
                </thead>
                <tbody>
                  {list.data.items.map((u) => (
                    <tr key={u.user_id} className="border-b border-border last:border-0 hover:bg-surface-muted/50">
                      <td className="px-4 py-3">
                        <Link href={`/users/${u.user_id}`} className="font-medium text-primary hover:underline">
                          {u.full_name}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">{u.employee_no}</td>
                      <td className="px-4 py-3">{u.department ?? "—"}</td>
                      <td className="px-4 py-3">{u.designation}</td>
                      <td className="px-4 py-3"><RoleBadge role={u.role} /></td>
                      <td className="px-4 py-3"><UserStatusBadge status={u.status} /></td>
                      <td className="whitespace-nowrap px-4 py-3">{u.last_login_at ? formatDateTime(u.last_login_at) : "Never"}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{u.question_count}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{u.upload_count}</td>
                      <td className="px-4 py-3">
                        {u.knowledge_permission_until ? (
                          <Badge title="Manage Knowledge Base">Until {formatDate(u.knowledge_permission_until)}</Badge>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {list.data.total > 0 && (
            <Pagination
              page={page}
              pageSize={pageSize}
              total={list.data.total}
              loading={list.switching}
              onPage={url.setPage}
              onPageSize={url.setPageSize}
            />
          )}
        </Card>
      )}

      <CreateUserDialog
        open={createOpen}
        departments={departments.data ?? []}
        onOpenChange={setCreateOpen}
        onCreated={(user, password) => {
          setCreated({ user, password });
          reloadAll();
        }}
      />
      <TempPasswordDialog
        open={created !== null}
        title="User created"
        who={created ? `${created.user.full_name} (${created.user.employee_no})` : ""}
        password={created?.password ?? ""}
        onClose={() => setCreated(null)}
      />
    </PageContainer>
  );
}
