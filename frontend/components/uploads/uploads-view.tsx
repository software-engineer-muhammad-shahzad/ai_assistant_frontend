"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { FolderUp, Info, Loader2, RefreshCw, Trash2, Upload } from "lucide-react";
import { PageContainer, PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { ConfirmDeleteDialog } from "@/components/ui/confirm-delete-dialog";
import { EmptyState, ErrorNotice } from "@/components/ui/empty-state";
import { FailureReason } from "@/components/ui/failure-reason";
import { FileIcon } from "@/components/ui/file-icon";
import { StatusBadge } from "@/components/ui/status-badge";
import { useToast } from "@/components/ui/toast";
import { Pagination } from "@/components/ui/pagination";
import { useDocumentSummary } from "@/hooks/use-document-summary";
import { useLoad } from "@/hooks/use-load";
import { useKeepPageInRange, useUrlList } from "@/hooks/use-url-list";
import {
  KNOWLEDGE_ACCEPT,
  MAX_UPLOAD_MB,
  UPLOAD_RETENTION_DAYS,
  deleteMyDocument,
  fileKindFromName,
  getMyDocumentsSummary,
  listMyDocuments,
  replaceMyDocument,
  uploadMyDocuments,
} from "@/lib/api";
import type { DocStatus, MyDocument } from "@/lib/types";
import { cn, daysUntil, formatDateTime, isStorageFullMessage } from "@/lib/utils";

const DOC_STATUSES: DocStatus[] = ["ready", "processing", "failed", "pending", "archived"];
const statusOf = (d: MyDocument): DocStatus => {
  const s = d.status.toLowerCase() as DocStatus;
  return DOC_STATUSES.includes(s) ? s : "pending";
};
const isActive = (d: MyDocument) => ["pending", "processing"].includes(statusOf(d));

function ExpiryLabel({ iso }: { iso: string | null }) {
  if (!iso) return <span>—</span>;
  const days = daysUntil(iso);
  return (
    <span className={cn(days <= 1 && "font-medium text-warning")}>
      {days === 0 ? "Expires today" : `Expires in ${days} ${days === 1 ? "day" : "days"}`}
    </span>
  );
}

export function UploadsView() {
  const url = useUrlList();
  const { page, pageSize } = url;
  const list = useLoad(() => listMyDocuments(page, pageSize), JSON.stringify([page, pageSize]));
  useKeepPageInRange(list, page, pageSize, url.setPage);
  const data = list.data;
  const toast = useToast();
  const pickRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);
  const [replaceTarget, setReplaceTarget] = useState<MyDocument | null>(null);
  const [toDelete, setToDelete] = useState<MyDocument | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  // While a file waits or is being indexed the list refreshes, and says when the file finishes.
  const { watch, forget } = useDocumentSummary(getMyDocumentsSummary, list.reload, (name, ok, error) => {
    if (ok) toast.success(`“${name}” is ready. You can ask questions about it.`);
    else
      toast.error(
        isStorageFullMessage(error) ? `“${name}” was not indexed. ${error}` : `Indexing failed for “${name}”.`,
      );
  });

  const tooBig = (f: File) => f.size > MAX_UPLOAD_MB * 1024 * 1024;

  async function upload(files: File[]) {
    const big = files.filter(tooBig);
    if (big.length) toast.error(`“${big[0].name}” is larger than ${MAX_UPLOAD_MB} MB.`);
    const ok = files.filter((f) => !tooBig(f));
    if (ok.length === 0) return;
    setUploading(true);
    try {
      const result = await uploadMyDocuments(ok);
      for (const r of result.rejected) toast.error(r.reason);
      if (result.accepted.length > 0) {
        toast.info("Uploaded. Indexing will start shortly.");
        url.setPage(1); // the newest files are on the first page
      }
      await watch(result.accepted.map((a) => a.file_name));
      list.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function replace(doc: MyDocument, file: File) {
    if (tooBig(file)) return toast.error(`“${file.name}” is larger than ${MAX_UPLOAD_MB} MB.`);
    setBusy(true);
    try {
      const result = await replaceMyDocument(doc.doc_id, file);
      toast.info(`“${doc.file_name}” is being replaced by “${file.name}”.`);
      if (result.file_name !== doc.file_name) await forget(doc.file_name);
      await watch([result.file_name]);
      url.setPage(1);
      list.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Replace failed.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete(doc: MyDocument) {
    setBusy(true);
    try {
      await deleteMyDocument(doc.doc_id);
      setToDelete(null);
      list.reload(); // after the last item of a page the list moves to the previous page
      void forget(doc.file_name);
      toast.success(`“${doc.file_name}” was deleted.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Delete failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title="My Uploads"
        description="Files you added for your own questions. They are private to you."
        actions={
          <Button onClick={() => pickRef.current?.click()} disabled={uploading}>
            {uploading ? <Loader2 className="animate-spin" /> : <Upload />} Upload files
          </Button>
        }
      />
      <input
        ref={pickRef}
        type="file"
        multiple
        accept={KNOWLEDGE_ACCEPT}
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) void upload(files);
        }}
      />
      <input
        ref={replaceRef}
        type="file"
        accept={KNOWLEDGE_ACCEPT}
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file && replaceTarget) void replace(replaceTarget, file);
        }}
      />

      <div className="mb-4 flex items-start gap-2 rounded-lg border border-border bg-info-bg p-3 text-sm text-info">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p>
          Your files are deleted automatically {UPLOAD_RETENTION_DAYS} days after you upload or
          replace them. You can delete them earlier at any time.
        </p>
      </div>

      {!data && !list.error && (
        <Card className="space-y-3 p-4" aria-busy="true" aria-label="Loading uploads">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}
        </Card>
      )}

      {list.error && (
        <ErrorNotice
          title="Could not load your uploads"
          message={list.error}
          action={<Button variant="secondary" size="sm" onClick={list.reload}>Try again</Button>}
        />
      )}

      {data && (
        <Card className="overflow-hidden">
          {data.items.length === 0 && data.total > 0 ? (
            <p className="p-6 text-sm text-muted-foreground" role="status">Loading…</p>
          ) : data.items.length === 0 ? (
            <EmptyState
              icon={FolderUp}
              title="No uploads yet"
              description="Upload a PDF, Word, PowerPoint, Excel, CSV, text or image file and ask questions about it in the chat."
              action={<Button onClick={() => pickRef.current?.click()}><Upload /> Upload files</Button>}
            />
          ) : (
            <div className={cn("overflow-x-auto", list.switching && "opacity-60")} aria-busy={list.switching}>
              <table className="w-full min-w-[760px] text-sm">
                <caption className="sr-only">Your uploaded files</caption>
                <thead>
                  <tr className="border-b border-border bg-surface-muted text-left text-muted-foreground">
                    <th scope="col" className="px-4 py-2.5 font-medium">File</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Status</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Uploaded</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Expires</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-medium">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((d) => (
                    <tr key={d.doc_id} className="border-b border-border align-top last:border-0">
                      <td className="px-4 py-3">
                        <div className="flex items-start gap-3">
                          <FileIcon kind={fileKindFromName(d.file_name)} className="mt-0.5" />
                          <div className="min-w-0">
                            <p className="font-medium break-words">{d.file_name}</p>
                            {d.origin === "CHAT" && (
                              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                                <span className="rounded-full bg-info-bg px-2 py-0.5 font-medium text-info">From chat</span>
                                {d.chat_session_id && d.chat_title ? (
                                  <Link href={`/?chat=${d.chat_session_id}`} className="font-medium text-primary hover:underline" dir="auto">
                                    Open chat: {d.chat_title}
                                  </Link>
                                ) : (
                                  <span className="text-muted-foreground">
                                    {d.chat_session_id ? "The chat was deleted" : "Not used in a chat yet"}
                                  </span>
                                )}
                              </p>
                            )}
                            {statusOf(d) === "failed" && d.error_message && (
                              <FailureReason message={d.error_message} />
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3"><StatusBadge status={statusOf(d)} /></td>
                      <td className="whitespace-nowrap px-4 py-3">{formatDateTime(d.uploaded_at)}</td>
                      <td className="whitespace-nowrap px-4 py-3"><ExpiryLabel iso={d.expires_at} /></td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={busy || isActive(d)}
                            onClick={() => { setReplaceTarget(d); replaceRef.current?.click(); }}
                            aria-label={`Replace ${d.file_name} with a new version`}
                          >
                            <RefreshCw /> Replace
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-danger hover:bg-danger-bg"
                            disabled={busy}
                            onClick={() => setToDelete(d)}
                            aria-label={`Delete ${d.file_name}`}
                          >
                            <Trash2 /> Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {data.total > 0 && (
            <Pagination
              page={page}
              pageSize={pageSize}
              total={data.total}
              loading={list.switching}
              onPage={url.setPage}
              onPageSize={url.setPageSize}
            />
          )}
        </Card>
      )}

      <ConfirmDeleteDialog
        open={toDelete !== null}
        title="Delete this file?"
        description={toDelete ? `“${toDelete.file_name}” will be removed permanently.` : ""}
        busy={busy}
        onCancel={() => setToDelete(null)}
        onConfirm={() => toDelete && confirmDelete(toDelete)}
      />
    </PageContainer>
  );
}
