"use client";

import { useState } from "react";
import { Archive, Database, Download, FileDown, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { PageContainer, PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState, ErrorNotice } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { useLoad } from "@/hooks/use-load";
import {
  archiveMonth,
  deleteMonth,
  downloadArchive,
  listArchives,
  verifyMonth,
  type ArchiveRow,
  type ArchiveStatus,
  type ArchiveType,
} from "@/lib/archives-api";
import { cn, formatBytes, formatDateTime } from "@/lib/utils";
import { ArchiveSearchPanel } from "./archive-search";

const STATUS: Record<ArchiveStatus, { label: string; className: string }> = {
  ready: { label: "Ready to archive", className: "bg-warning-bg text-warning" },
  archived: { label: "Archived, not verified", className: "bg-info-bg text-info" },
  verified: { label: "Verified", className: "bg-success-bg text-success" },
  deleted: { label: "Deleted from database", className: "bg-surface-muted text-muted-foreground" },
};

const TYPE_LABEL: Record<ArchiveType, string> = { chats: "Chats", audit: "Activity log" };

const count = (n: number) => n.toLocaleString();

/** "12,480 chats (24,960 messages)" / "31,902 activity records" */
function recordsText(row: ArchiveRow) {
  return row.type === "chats"
    ? `${count(row.records)} chats (${count(row.messages)} messages)`
    : `${count(row.records)} activity records`;
}

export function ArchivesView() {
  const toast = useToast();
  const list = useLoad(listArchives, "archives");
  const [busy, setBusy] = useState<string | null>(null); // "chats:2026-09:archive"
  const [toDelete, setToDelete] = useState<ArchiveRow | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const rows = list.data?.items ?? [];

  async function run(row: ArchiveRow, step: "archive" | "verify", action: () => Promise<ArchiveRow>, done: string) {
    setBusy(`${row.type}:${row.month}:${step}`);
    try {
      const result = await action();
      if (result.status === "verified") toast.success(done);
      else toast.error(result.verify_error ?? "The archive could not be verified.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
      list.reload();
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setBusy(`${toDelete.type}:${toDelete.month}:delete`);
    setDeleteError(null);
    try {
      await deleteMonth(toDelete.type, toDelete.month);
      toast.success(`${toDelete.label} was deleted from the database. The archive file keeps it.`);
      setToDelete(null);
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : "Could not delete.");
    } finally {
      setBusy(null);
      list.reload();
    }
  }

  async function download(row: ArchiveRow, kind: "csv" | "download") {
    setBusy(`${row.type}:${row.month}:${kind}`);
    try {
      await downloadArchive(row.type, row.month, kind);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The download failed.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title="Archives"
        description="Move old chats and activity records out of the database, one month at a time. Nothing is archived or deleted automatically."
        actions={
          <Button variant="secondary" onClick={list.reload} disabled={list.loading}>
            <RefreshCw className={list.loading ? "animate-spin" : undefined} /> Refresh
          </Button>
        }
      />

      <Card className="mb-4 p-4 text-sm">
        <ol className="grid gap-3 sm:grid-cols-3">
          <li>
            <p className="font-semibold">1. Archive now</p>
            <p className="text-muted-foreground">
              Saves the whole month (users, questions, answers, sources) in a compressed file outside the database.
              Nothing is deleted.
            </p>
          </li>
          <li>
            <p className="font-semibold">2. Verified</p>
            <p className="text-muted-foreground">
              The file is read back and its record counts are compared with the database. This happens straight away.
            </p>
          </li>
          <li>
            <p className="font-semibold">3. Delete from database</p>
            <p className="text-muted-foreground">
              Only for a verified month. It frees space in the database; the file keeps the history for good.
            </p>
          </li>
        </ol>
        {list.data && (
          <p className="mt-3 text-xs text-muted-foreground">
            The newest {list.data.keep_months.chats} months of chats and {list.data.keep_months.audit} months of
            activity stay in the database. Only complete older months can be archived.
          </p>
        )}
      </Card>

      {list.error && (
        <ErrorNotice
          title="Could not load the archives"
          message={list.error}
          action={<Button variant="secondary" size="sm" onClick={list.reload}>Try again</Button>}
        />
      )}

      {!list.data && !list.error && (
        <Card className="space-y-3 p-4" aria-busy="true" aria-label="Loading archives">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}
        </Card>
      )}

      {list.data && (
        <Card className="overflow-hidden">
          {rows.length === 0 ? (
            <EmptyState
              icon={Archive}
              title="Nothing to archive yet"
              description="Months appear here when they are older than the keep period and have chats or activity records."
            />
          ) : (
            <div className="overflow-x-auto" aria-busy={list.loading}>
              <table className="w-full min-w-[960px] text-sm">
                <caption className="sr-only">Months that can be archived</caption>
                <thead>
                  <tr className="border-b border-border bg-surface-muted text-left text-muted-foreground">
                    <th scope="col" className="px-4 py-2.5 font-medium">Type</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Month</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Records</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Size</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Status</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const key = `${row.type}:${row.month}`;
                    const working = busy?.startsWith(key) ?? false;
                    const status = STATUS[row.status];
                    const archived = row.status !== "ready";
                    return (
                      <tr key={key} className="border-b border-border align-top last:border-0">
                        <td className="whitespace-nowrap px-4 py-3 font-medium">{TYPE_LABEL[row.type]}</td>
                        <td className="whitespace-nowrap px-4 py-3">{row.label}</td>
                        <td className="px-4 py-3">{recordsText(row)}</td>
                        <td className="whitespace-nowrap px-4 py-3">
                          {row.size_bytes === null ? "—" : formatBytes(row.size_bytes)}
                        </td>
                        <td className="px-4 py-3">
                          <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium", status.className)}>
                            {status.label}
                          </span>
                          {row.status === "ready" && row.days_waiting !== null && row.days_waiting >= 7 && (
                            <p className="mt-1 text-xs text-danger">Waiting for {row.days_waiting} days</p>
                          )}
                          {row.status === "verified" && row.verified_at && (
                            <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(row.verified_at)}</p>
                          )}
                          {row.status === "archived" && row.verify_error && (
                            <p role="alert" className="mt-1 max-w-xs text-xs text-danger">{row.verify_error}</p>
                          )}
                          {row.status === "deleted" && row.deleted_at && (
                            <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(row.deleted_at)}</p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-2">
                            {(row.status === "ready" || row.status === "archived") && (
                              <Button
                                size="sm"
                                disabled={working}
                                onClick={() => run(row, "archive", () => archiveMonth(row.type, row.month), `${row.label} was archived and verified.`)}
                              >
                                {busy === `${key}:archive` ? <Loader2 className="animate-spin" /> : <Archive />}
                                {row.status === "ready" ? "Archive now" : "Archive again"}
                              </Button>
                            )}
                            {row.status === "archived" && (
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={working}
                                onClick={() => run(row, "verify", () => verifyMonth(row.type, row.month), `${row.label} is verified.`)}
                              >
                                {busy === `${key}:verify` ? <Loader2 className="animate-spin" /> : <ShieldCheck />}
                                Verify
                              </Button>
                            )}
                            {row.status !== "deleted" && (
                              <Button
                                size="sm"
                                variant="danger"
                                disabled={row.status !== "verified" || working}
                                title={row.status === "verified" ? undefined : "Archive and verify the month first"}
                                onClick={() => {
                                  setDeleteError(null);
                                  setToDelete(row);
                                }}
                              >
                                <Database /> Delete from database
                              </Button>
                            )}
                            {archived && (
                              <>
                                <Button size="sm" variant="secondary" disabled={working} onClick={() => download(row, "csv")}>
                                  {busy === `${key}:csv` ? <Loader2 className="animate-spin" /> : <FileDown />} CSV
                                </Button>
                                <Button size="sm" variant="secondary" disabled={working} onClick={() => download(row, "download")}>
                                  {busy === `${key}:download` ? <Loader2 className="animate-spin" /> : <Download />} Full file
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      <ArchiveSearchPanel />

      <ConfirmDialog
        open={toDelete !== null}
        title={toDelete ? `Delete ${toDelete.label} from the database?` : ""}
        description={
          toDelete
            ? `${recordsText(toDelete)} are safely archived (${toDelete.file}). ` +
              "They will be removed from the database to free space. You can still search them and download them from the archive."
            : ""
        }
        confirmLabel="Delete from database"
        danger
        busy={busy === (toDelete ? `${toDelete.type}:${toDelete.month}:delete` : "")}
        error={deleteError}
        onCancel={() => setToDelete(null)}
        onConfirm={() => void confirmDelete()}
      />
    </PageContainer>
  );
}

