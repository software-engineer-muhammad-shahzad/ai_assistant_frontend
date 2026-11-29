"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Download, History, Loader2, XCircle } from "lucide-react";
import { PageContainer, PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorNotice, LoadingRows } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { StatusPill } from "@/components/ui/status-badge";
import { DataTable, Td, Th, Truncate } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { useLoad } from "@/hooks/use-load";
import { oneOf, useKeepPageInRange, useUrlList } from "@/hooks/use-url-list";
import { ACTIONS, actionMeta, describeEvent } from "@/lib/audit-format";
import { exportAuditCsv, listAudit, listDepartments, type AuditFilters } from "@/lib/auth-api";
import { formatDateTime, formatRelative } from "@/lib/format";
import { EventIcon } from "./event-icon";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const FILTER_LABEL = "mb-1 text-xs text-muted-foreground";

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
        <Field label="User (employee no.)" htmlFor="a-user" className="min-w-40 flex-1" labelClassName={FILTER_LABEL}>
          <Input id="a-user" value={form.user} onChange={type("user")} placeholder="e.g. e1001" />
        </Field>
        <Field label="Department" htmlFor="a-dept" className="w-44" labelClassName={FILTER_LABEL}>
          <Select id="a-dept" className="w-full px-2" value={form.department} onChange={type("department")}>
            <option value="">All departments</option>
            {(departments.data ?? []).map((d) => (
              <option key={d.department_id} value={d.department_id}>{d.name}</option>
            ))}
          </Select>
        </Field>
        <Field label="Action" htmlFor="a-action" className="w-52" labelClassName={FILTER_LABEL}>
          <Select id="a-action" className="w-full px-2" value={form.action} onChange={type("action")}>
            <option value="">All actions</option>
            {ACTIONS.map((a) => (
              <option key={a} value={a}>{actionMeta(a).label}</option>
            ))}
          </Select>
        </Field>
        <Field label="From" htmlFor="a-from" className="w-36" labelClassName={FILTER_LABEL}>
          <Input id="a-from" className="w-full px-2" type="date" value={form.dateFrom} onChange={type("dateFrom")} />
        </Field>
        <Field label="To" htmlFor="a-to" className="w-36" labelClassName={FILTER_LABEL}>
          <Input id="a-to" className="w-full px-2" type="date" value={form.dateTo} onChange={type("dateTo")} />
        </Field>
        <Button type="submit">Apply</Button>
        {filtersActive && <Button variant="ghost" onClick={clear}>Clear</Button>}
      </form>

      {list.error && <ErrorNotice className="mb-4" title="Could not load the activity" message={list.error} onRetry={list.reload} />}
      {!list.data && !list.error && <LoadingRows label="Loading activity" rows={6} />}

      {list.data && (
        <Card className="overflow-clip">
          {list.data.items.length === 0 && list.data.total > 0 ? (
            <p className="p-6 text-sm text-muted-foreground" role="status">Loading…</p>
          ) : list.data.items.length === 0 ? (
            <EmptyState
              icon={History}
              title={filtersActive ? "No events match your filters" : "No activity yet"}
              description={filtersActive ? "Try other filters." : "What people do in the system will appear here."}
            />
          ) : (
            <DataTable
              caption="Audit events"
              minWidth={900}
              busy={list.switching}
              head={
                <>
                  <Th>Time</Th>
                  <Th>User</Th>
                  <Th>Action</Th>
                  <Th>Details</Th>
                  <Th>IP</Th>
                  <Th>Result</Th>
                </>
              }
            >
              {list.data.items.map((e) => (
                <tr key={e.audit_id}>
                  <Td className="whitespace-nowrap">
                    {formatDateTime(e.event_time)}
                    <span className="block text-xs text-muted-foreground">{formatRelative(e.event_time)}</span>
                  </Td>
                  <Td>
                    {e.user_id ? (
                      <Link href={`/users/${e.user_id}`} className="block font-medium text-primary hover:underline">
                        <Truncate text={e.full_name || e.username || "—"} className="max-w-[11rem]" />
                      </Link>
                    ) : (
                      <Truncate text={e.username ?? "—"} className="max-w-[11rem]" />
                    )}
                    <Truncate
                      text={[e.full_name ? e.username : null, e.department].filter(Boolean).join(" · ")}
                      className="max-w-[11rem] text-xs text-muted-foreground"
                    />
                  </Td>
                  <Td>
                    <span className="flex items-center gap-2">
                      <EventIcon action={e.action} success={e.success} />
                      <span className="min-w-28">{actionMeta(e.action).label}</span>
                    </span>
                  </Td>
                  <Td className="w-full">
                    <span dir="auto" title={describeEvent(e) || undefined} className="line-clamp-2 min-w-40 max-w-md break-words text-left text-muted-foreground">
                      {describeEvent(e) || "—"}
                    </span>
                  </Td>
                  <Td className="whitespace-nowrap">{e.ip_address ?? "—"}</Td>
                  <Td>
                    <StatusPill tone={e.success ? "success" : "danger"} icon={e.success ? CheckCircle2 : XCircle}>
                      {e.success ? "OK" : "Failed"}
                    </StatusPill>
                  </Td>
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
    </PageContainer>
  );
}
