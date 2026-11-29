"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Download, History, Loader2, XCircle } from "lucide-react";
import { PageContainer, PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { EmptyState, ErrorNotice } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { useToast } from "@/components/ui/toast";
import { useLoad } from "@/hooks/use-load";
import { oneOf, useKeepPageInRange, useUrlList } from "@/hooks/use-url-list";
import { ACTIONS, actionMeta, describeEvent } from "@/lib/audit-format";
import { exportAuditCsv, listAudit, listDepartments, type AuditFilters } from "@/lib/auth-api";
import { cn, formatDateTime } from "@/lib/utils";
import { EventIcon } from "./event-icon";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function ActivityView() {
  const toast = useToast();
  const url = useUrlList();
  const { page, pageSize } = url;
  // The filters that are in force are in the address; the boxes hold what is typed until "Apply" is pressed.
  const applied = {
    user: url.get("user"),
    department: /^\d+$/.test(url.get("department")) ? url.get("department") : "",
    action: oneOf(url.get("action"), ACTIONS),
    dateFrom: DATE.test(url.get("from")) ? url.get("from") : "",
    dateTo: DATE.test(url.get("to")) ? url.get("to") : "",
  };
  const appliedKey = JSON.stringify(applied);
  const [form, setForm] = useState<Record<keyof typeof applied, string>>(applied);
  const [shownFor, setShownFor] = useState(appliedKey);
  if (appliedKey !== shownFor) {
    setShownFor(appliedKey); // Back, reload or "Clear": the boxes follow the address
    setForm(applied);
  }
  const [exporting, setExporting] = useState(false);

  const departments = useLoad(listDepartments, "departments");

  // dates are local calendar days; the server treats them as UTC days
  const filters: AuditFilters = {
    user: applied.user.trim() || undefined,
    department_id: applied.department ? Number(applied.department) : undefined,
    action: applied.action || undefined,
    date_from: applied.dateFrom || undefined,
    date_to: applied.dateTo || undefined,
  };
  const list = useLoad(
    () => listAudit({ ...filters, page, page_size: pageSize }),
    JSON.stringify([filters, page, pageSize]),
  );
  useKeepPageInRange(list, page, pageSize, url.setPage);

  function apply(e: React.FormEvent) {
    e.preventDefault();
    url.set({
      user: form.user.trim(),
      department: form.department,
      action: form.action,
      from: form.dateFrom,
      to: form.dateTo,
    });
  }
  function clear() {
    const nothing = { user: "", department: "", action: "", dateFrom: "", dateTo: "" };
    setForm(nothing);
    url.set({ user: "", department: "", action: "", from: "", to: "" });
  }
  const type = (name: keyof typeof applied) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [name]: e.target.value }));

  async function exportCsv() {
    setExporting(true);
    try {
      await exportAuditCsv(filters);
      toast.success("The CSV file was downloaded.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Export failed.");
    } finally {
      setExporting(false);
    }
  }

  const filtersActive = Object.values(applied).some(Boolean);

  return (
    <PageContainer>
      <PageHeader
        title="Activity"
        description="Everything that happens in the system is recorded here."
        actions={
          <Button variant="secondary" onClick={exportCsv} disabled={exporting}>
            {exporting ? <Loader2 className="animate-spin" /> : <Download />} Export CSV
          </Button>
        }
      />

      <form onSubmit={apply} className="mb-4 flex flex-wrap items-end gap-3">
        <div className="min-w-44 flex-1">
          <label htmlFor="a-user" className="mb-1 block text-xs font-medium text-muted-foreground">User (employee no.)</label>
          <Input id="a-user" value={form.user} onChange={type("user")} placeholder="e.g. e1001" />
        </div>
        <div>
          <label htmlFor="a-dept" className="mb-1 block text-xs font-medium text-muted-foreground">Department</label>
          <Select id="a-dept" value={form.department} onChange={type("department")}>
            <option value="">All departments</option>
            {(departments.data ?? []).map((d) => (
              <option key={d.department_id} value={d.department_id}>{d.name}</option>
            ))}
          </Select>
        </div>
        <div>
          <label htmlFor="a-action" className="mb-1 block text-xs font-medium text-muted-foreground">Action</label>
          <Select id="a-action" value={form.action} onChange={type("action")}>
            <option value="">All actions</option>
            {ACTIONS.map((a) => (
              <option key={a} value={a}>{actionMeta(a).label}</option>
            ))}
          </Select>
        </div>
        <div>
          <label htmlFor="a-from" className="mb-1 block text-xs font-medium text-muted-foreground">From</label>
          <Input id="a-from" type="date" value={form.dateFrom} onChange={type("dateFrom")} />
        </div>
        <div>
          <label htmlFor="a-to" className="mb-1 block text-xs font-medium text-muted-foreground">To</label>
          <Input id="a-to" type="date" value={form.dateTo} onChange={type("dateTo")} />
        </div>
        <Button type="submit">Apply</Button>
        {filtersActive && <Button variant="ghost" onClick={clear}>Clear</Button>}
      </form>

      {list.error && (
        <ErrorNotice
          title="Could not load the activity"
          message={list.error}
          action={<Button variant="secondary" size="sm" onClick={list.reload}>Try again</Button>}
        />
      )}

      {!list.data && !list.error && (
        <Card className="space-y-3 p-4" aria-busy="true" aria-label="Loading activity">
          {[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-10" />)}
        </Card>
      )}

      {list.data && (
        <Card className="overflow-hidden">
          {list.data.items.length === 0 && list.data.total > 0 ? (
            <p className="p-6 text-sm text-muted-foreground" role="status">Loading…</p>
          ) : list.data.items.length === 0 ? (
            <EmptyState
              icon={History}
              title={filtersActive ? "No events match your filters" : "No activity recorded yet"}
              description={filtersActive ? "Try other filters." : undefined}
            />
          ) : (
            <div className={cn("overflow-x-auto", list.switching && "opacity-60")} aria-busy={list.switching}>
              <table className="w-full min-w-[1000px] text-sm">
                <caption className="sr-only">Audit events</caption>
                <thead>
                  <tr className="border-b border-border bg-surface-muted text-left text-muted-foreground">
                    <th scope="col" className="px-4 py-2.5 font-medium">Time</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">User</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Department</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Action</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Details</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">IP</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {list.data.items.map((e) => (
                    <tr key={e.audit_id} className="border-b border-border align-top last:border-0">
                      <td className="whitespace-nowrap px-4 py-3">{formatDateTime(e.event_time)}</td>
                      <td className="px-4 py-3">
                        {e.user_id ? (
                          <Link href={`/users/${e.user_id}`} className="font-medium text-primary hover:underline">
                            {e.full_name || e.username}
                          </Link>
                        ) : (
                          <span>{e.username ?? "—"}</span>
                        )}
                        {e.username && e.full_name && (
                          <p className="text-xs text-muted-foreground">{e.username}</p>
                        )}
                      </td>
                      <td className="px-4 py-3">{e.department ?? "—"}</td>
                      <td className="px-4 py-3">
                        <span className="flex items-center gap-2 whitespace-nowrap">
                          <EventIcon action={e.action} success={e.success} />
                          {actionMeta(e.action).label}
                        </span>
                      </td>
                      <td className="max-w-md px-4 py-3 break-words text-muted-foreground">{describeEvent(e) || "—"}</td>
                      <td className="whitespace-nowrap px-4 py-3">{e.ip_address ?? "—"}</td>
                      <td className="px-4 py-3">
                        {e.success ? (
                          <span className="inline-flex items-center gap-1 text-success"><CheckCircle2 className="size-4" aria-hidden="true" /> OK</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-danger"><XCircle className="size-4" aria-hidden="true" /> Failed</span>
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
    </PageContainer>
  );
}
