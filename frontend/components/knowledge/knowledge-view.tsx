"use client";

import { useState } from "react";
import { AlertTriangle, BookOpen, Files, Layers, RefreshCw, Trash2, Upload } from "lucide-react";
import { PageContainer, PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState, ErrorNotice } from "@/components/ui/empty-state";
import { FailureReason } from "@/components/ui/failure-reason";
import { FILE_KIND_LABEL, FileIcon } from "@/components/ui/file-icon";
import { Select } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { RowMenu } from "@/components/ui/row-menu";
import { SearchInput } from "@/components/ui/search-input";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { DataTable, Td, Th, Truncate } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { useDocumentSummary } from "@/hooks/use-document-summary";
import { useLoad } from "@/hooks/use-load";
import { oneOf, useKeepPageInRange, useSearchBox, useUrlList } from "@/hooks/use-url-list";
import {
  deleteKnowledgeDoc,
  getKnowledgeSummary,
  listKnowledgeDocs,
  reindexDoc,
  uploadDocuments,
} from "@/lib/api";
import { formatDateTime, formatNumber } from "@/lib/format";
import type { DocStatus, FileKind, KnowledgeDoc } from "@/lib/types";
import { isStorageFullMessage } from "@/lib/utils";
import { KnowledgeSkeleton } from "./knowledge-skeleton";
import { UploadDialog } from "./upload-dialog";

const STATUS_FILTERS = ["ready", "processing", "pending", "failed"] as const;
const isActive = (s: DocStatus) => s === "pending" || s === "processing";
const NOT_STORED = "The original file is not stored. Upload it again.";

export function KnowledgeView() {
  const url = useUrlList();
  const { page, pageSize } = url;
  const q = url.get("q");
  const status = oneOf(url.get("status"), STATUS_FILTERS);
  const kind = oneOf(url.get("type"), Object.keys(FILE_KIND_LABEL) as FileKind[]);
  const [query, setQuery] = useSearchBox(q, (text) => url.set({ q: text }, "replace"));
  const list = useLoad(
    () => listKnowledgeDocs({ q, status, kind, page, pageSize }),
    JSON.stringify([q, status, kind, page, pageSize]),
  );
  useKeepPageInRange(list, page, pageSize, url.setPage);
  const toast = useToast();
  const [toDelete, setToDelete] = useState<KnowledgeDoc | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);

  // Totals of all documents; while anything is being indexed it refreshes, and says when a document finishes.
  const { summary, watch, forget } = useDocumentSummary(getKnowledgeSummary, list.reload, (name, ok, error) => {
    if (ok) toast.success(`“${name}” is indexed and ready.`);
    else
      toast.error(
        isStorageFullMessage(error)
          ? `“${name}” was not indexed. ${error}`
          : `Indexing failed for “${name}”. See the error in the list.`,
      );
  });

  async function handleUpload(files: File[]) {
    // Throws on network / server errors; the dialog shows that message.
    const result = await uploadDocuments(files);
    for (const r of result.rejected) toast.error(r.reason);
    if (result.accepted.length > 0) {
      const n = result.accepted.length;
      toast.success(
        n === 1
          ? `“${result.accepted[0].file_name}” uploaded. Indexing will start shortly.`
          : `${n} files uploaded. Indexing will run one file at a time.`,
      );
      url.setPage(1); // the newest documents are on the first page
    }
    await watch(result.accepted.map((a) => a.file_name));
    list.reload();
  }

  async function handleReindex(doc: KnowledgeDoc) {
    setBusyId(doc.id);
    try {
      await reindexDoc(doc.id);
      toast.info(`Re-indexing “${doc.name}”…`);
      await watch([doc.name]);
      list.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Re-index failed.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(doc: KnowledgeDoc) {
    setBusyId(doc.id);
    try {
      await deleteKnowledgeDoc(doc.id);
      setToDelete(null);
      list.reload(); // after the last item of a page the list moves to the previous page
      void forget(doc.name);
      toast.success(`“${doc.name}” was deleted.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Delete failed.");
    } finally {
      setBusyId(null);
    }
  }

  const filtersActive = q !== "" || status !== "" || kind !== "";
  const data = list.data;
  function clearFilters() {
    setQuery("");
    url.set({ q: "", status: "", type: "" });
  }

  return (
    <PageContainer>
      <PageHeader
        title="Knowledge Base"
        description="Policy, SOP and reference documents the assistant can answer from."
        actions={
          <Button onClick={() => setUploadOpen(true)}>
            <Upload /> Upload documents
          </Button>
        }
      />

      <UploadDialog open={uploadOpen} onOpenChange={setUploadOpen} onSubmit={handleUpload} />

      {list.error && (
        <ErrorNotice className="mb-4" title="Could not load documents" message={list.error} onRetry={list.reload} />
      )}
      {!data && !list.error && <KnowledgeSkeleton />}

      {data && (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <StatCard label="Total documents" value={summary?.total ?? null} icon={Files} />
            <StatCard label="Total chunks" value={summary?.chunks ?? null} icon={Layers} />
            <StatCard label="Failed" value={summary?.failed ?? null} icon={AlertTriangle} danger />
          </div>

          <div className="mb-4 flex flex-wrap items-center gap-3">
            <SearchInput id="kb-search" label="Search documents" placeholder="Search documents…" value={query} onChange={setQuery} />
            <div className="min-w-0 max-w-full sm:max-w-72">
              <label htmlFor="kb-status" className="sr-only">Filter by status</label>
              <Select id="kb-status" value={status} onChange={(e) => url.set({ status: e.target.value })}>
                <option value="">All statuses</option>
                <option value="ready">Ready</option>
                <option value="processing">Processing</option>
                <option value="pending">Pending</option>
                <option value="failed">Failed</option>
              </Select>
            </div>
            <div className="min-w-0 max-w-full sm:max-w-72">
              <label htmlFor="kb-kind" className="sr-only">Filter by file type</label>
              <Select id="kb-kind" value={kind} onChange={(e) => url.set({ type: e.target.value })}>
                <option value="">All file types</option>
                {(Object.keys(FILE_KIND_LABEL) as FileKind[]).map((k) => (
                  <option key={k} value={k}>{FILE_KIND_LABEL[k]}</option>
                ))}
              </Select>
            </div>
          </div>

          <Card className="overflow-clip">
            {data.items.length === 0 && data.total > 0 ? (
              <p className="p-6 text-sm text-muted-foreground" role="status">Loading…</p>
            ) : data.items.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title={filtersActive ? "No documents match your filters" : "No documents yet"}
                description={
                  filtersActive
                    ? "Try a different search or clear the filters."
                    : "Upload your policy and SOP files. They will appear here while they are indexed."
                }
                action={
                  !filtersActive ? (
                    <Button onClick={() => setUploadOpen(true)}>
                      <Upload /> Upload documents
                    </Button>
                  ) : (
                    <Button variant="secondary" size="sm" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  )
                }
              />
            ) : (
              <DataTable
                caption="Indexed documents"
                minWidth={760}
                busy={list.switching}
                head={
                  <>
                    <Th>Name</Th>
                    <Th>Status</Th>
                    <Th numeric>Pages</Th>
                    <Th numeric>Chunks</Th>
                    <Th>Indexed</Th>
                    <Th numeric><span className="sr-only">Actions</span></Th>
                  </>
                }
              >
                {data.items.map((d) => (
                  <tr key={d.id}>
                    <Td>
                      <div className="flex items-center gap-3">
                        <FileIcon kind={d.kind} />
                        <div className="min-w-0">
                          <Truncate text={d.name} className="max-w-[18rem] font-medium xl:max-w-[26rem]" />
                          {d.status === "failed" && d.error && <FailureReason message={d.error} />}
                        </div>
                      </div>
                    </Td>
                    <Td><StatusBadge status={d.status} /></Td>
                    <Td numeric>{d.pages === null ? "—" : formatNumber(d.pages)}</Td>
                    <Td numeric>{d.chunks === null ? "—" : formatNumber(d.chunks)}</Td>
                    <Td className="whitespace-nowrap">{formatDateTime(d.indexedAt)}</Td>
                    <Td numeric>
                      <RowMenu
                        label={`Actions for ${d.name}`}
                        actions={[
                          {
                            label: "Re-index",
                            icon: RefreshCw,
                            onSelect: () => void handleReindex(d),
                            disabled: busyId === d.id || isActive(d.status) || !d.canReindex,
                            reason: !d.canReindex ? NOT_STORED : "This document is being processed.",
                          },
                          { label: "Delete", icon: Trash2, danger: true, disabled: busyId === d.id, onSelect: () => setToDelete(d) },
                        ]}
                      />
                    </Td>
                  </tr>
                ))}
              </DataTable>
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
        </>
      )}

      <ConfirmDialog
        open={toDelete !== null}
        title="Delete this document?"
        description={
          toDelete
            ? `“${toDelete.name}” and all its indexed chunks will be removed. The assistant will no longer answer from it.`
            : ""
        }
        confirmLabel="Delete document"
        danger
        busy={busyId !== null && busyId === toDelete?.id}
        onCancel={() => setToDelete(null)}
        onConfirm={() => toDelete && void handleDelete(toDelete)}
      />
    </PageContainer>
  );
}
