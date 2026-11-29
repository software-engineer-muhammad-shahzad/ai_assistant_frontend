"use client";

import { useState } from "react";
import Link from "next/link";
import { Lock, ShieldCheck, UserCheck, UserPlus, Users } from "lucide-react";
import { PageContainer, PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorNotice, LoadingRows } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { StatCard } from "@/components/ui/stat-card";
import { DataTable, Td, Th, Truncate } from "@/components/ui/table";
import { useLoad } from "@/hooks/use-load";
import { oneOf, useKeepPageInRange, useSearchBox, useUrlList } from "@/hooks/use-url-list";
import { listDepartments, listUsers } from "@/lib/auth-api";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import type { AuthUser, Role, UserStatus } from "@/lib/types";
import { RoleBadge, UserStatusBadge } from "./badges";
import { CreateUserDialog } from "./create-user-dialog";
import { TempPasswordDialog } from "./temp-password-dialog";

const ROLES = ["ADMIN", "USER"] as const;
const STATUSES = ["active", "disabled", "locked", "expired"] as const;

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
        <SearchInput id="u-search" label="Search users" placeholder="Search name, employee number or designation…" value={search} onChange={setSearch} />
        <div className="min-w-0 max-w-full sm:max-w-72">
          <label htmlFor="u-dept" className="sr-only">Filter by department</label>
          <Select id="u-dept" value={department} onChange={(e) => url.set({ department: e.target.value })}>
            <option value="">All departments</option>
            {(departments.data ?? []).map((d) => (
              <option key={d.department_id} value={d.department_id}>{d.name}</option>
            ))}
          </Select>
        </div>
        <div className="min-w-0 max-w-full sm:max-w-72">
          <label htmlFor="u-role" className="sr-only">Filter by role</label>
          <Select id="u-role" value={role} onChange={(e) => url.set({ role: e.target.value })}>
            <option value="">All roles</option>
            <option value="ADMIN">Administrator</option>
            <option value="USER">User</option>
          </Select>
        </div>
        <div className="min-w-0 max-w-full sm:max-w-72">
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

      {list.error && <ErrorNotice className="mb-4" title="Could not load users" message={list.error} onRetry={list.reload} />}
      {!list.data && !list.error && <LoadingRows label="Loading users" />}

      {list.data && (
        <Card className="overflow-clip">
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
            <DataTable
              caption="Users"
              minWidth={900}
              busy={list.switching}
              head={
                <>
                  <Th>Name</Th>
                  <Th>Department</Th>
                  <Th>Role</Th>
                  <Th>Status</Th>
                  <Th>Last login</Th>
                  <Th numeric>Questions</Th>
                  <Th numeric>Uploads</Th>
                </>
              }
            >
              {list.data.items.map((u) => (
                <tr key={u.user_id}>
                  <Td>
                    <Link href={`/users/${u.user_id}`} className="block font-medium text-primary hover:underline">
                      <Truncate text={u.full_name} className="max-w-[13rem]" />
                    </Link>
                    <span className="block text-xs text-muted-foreground">{u.employee_no}</span>
                  </Td>
                  <Td>
                    <Truncate text={u.department ?? "—"} className="max-w-[11rem]" />
                    <Truncate text={u.designation} className="max-w-[11rem] text-xs text-muted-foreground" />
                  </Td>
                  <Td><RoleBadge role={u.role} /></Td>
                  <Td>
                    <UserStatusBadge status={u.status} />
                    {u.knowledge_permission_until && (
                      <span className="mt-1 block whitespace-nowrap text-xs text-muted-foreground" title="Temporary access to manage the Knowledge Base">
                        Access until {formatDate(u.knowledge_permission_until)}
                      </span>
                    )}
                  </Td>
                  <Td className="whitespace-nowrap">{u.last_login_at ? formatDateTime(u.last_login_at) : "Never"}</Td>
                  <Td numeric>{formatNumber(u.question_count)}</Td>
                  <Td numeric>{formatNumber(u.upload_count)}</Td>
                </tr>
              ))}
            </DataTable>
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
