"use client";

import { AlertTriangle, CheckCircle2, HardDrive, XCircle } from "lucide-react";
import { Card, Skeleton } from "@/components/ui/card";
import type { OracleStorageReport as StorageReport, StorageReport as AnyStorageReport } from "@/lib/types";
import { PostgresStorageCard } from "./storage-card-postgres";
import { cn } from "@/lib/utils";

const DANGER_PERCENT = 90;

/** "4.3 MB", "812 MB", "1.25 GB". */
export function formatMb(mb: number): string {
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  if (mb >= 100) return `${mb.toFixed(0)} MB`;
  return `${mb.toFixed(1)} MB`;
}

export function storageLevel(data: StorageReport): "ok" | "warning" | "danger" {
  if (data.percent_used >= DANGER_PERCENT) return "danger";
  return data.warning ? "warning" : "ok";
}

/** The usage bar. The tick shows where the warning starts. */
function UsageBar({ data }: { data: StorageReport }) {
  const level = storageLevel(data);
  const width = Math.min(100, Math.max(data.percent_used, data.used_bytes > 0 ? 0.6 : 0));
  return (
    <div className="mt-3">
      <div
        role="progressbar"
        aria-label="Database storage used"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(data.percent_used * 100) / 100}
        aria-valuetext={`${data.percent_used}% of ${data.limit_gb} GB used`}
        className="relative h-3 w-full overflow-hidden rounded-full bg-surface-muted"
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-500",
            level === "ok" && "bg-success",
            level === "warning" && "bg-warning",
            level === "danger" && "bg-danger",
          )}
          style={{ width: `${width}%` }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-y-0 w-px bg-foreground/50"
          style={{ left: `${Math.min(data.warn_percent, 100)}%` }}
          title={`Warning level ${data.warn_percent}%`}
        />
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted-foreground">
        <span>0</span>
        <span>Warning at {data.warn_percent}%</span>
        <span>{data.limit_gb} GB</span>
      </div>
    </div>
  );
}

export function StorageCard({
  state,
}: {
  state: { data: AnyStorageReport | null; loading: boolean; error: string | null };
}) {
  // PostgreSQL has no size limit: another card (free disk space) for it
  if (state.data?.backend === "postgres") return <PostgresStorageCard state={{ ...state, data: state.data }} />;
  const data = state.data as StorageReport | null;
  const { loading, error } = state;
  const level = data ? storageLevel(data) : "ok";
  const ok = !loading && !error && data !== null;

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-md bg-accent text-accent-foreground">
            <HardDrive className="size-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-semibold">Database storage</h2>
            <p className="text-xs text-muted-foreground">
              <code>GET /admin/storage</code> — Oracle Free keeps at most {data?.limit_gb ?? 12} GB of data
            </p>
          </div>
        </div>
        {loading ? (
          <Skeleton className="h-6 w-24 rounded-full" />
        ) : (
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
              !ok && "bg-danger-bg text-danger",
              ok && level === "ok" && "bg-success-bg text-success",
              ok && level === "warning" && "bg-warning-bg text-warning",
              ok && level === "danger" && "bg-danger-bg text-danger",
            )}
          >
            {!ok || level === "danger" ? (
              <XCircle className="size-3.5" aria-hidden="true" />
            ) : level === "warning" ? (
              <AlertTriangle className="size-3.5" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="size-3.5" aria-hidden="true" />
            )}
            {!ok ? "Problem" : level === "ok" ? "OK" : level === "warning" ? "Warning" : "Almost full"}
          </span>
        )}
      </div>

      <div className="mt-4 border-t border-border pt-4 text-sm" aria-live="polite">
        {loading && (
          <div className="space-y-2" aria-busy="true">
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        )}
        {error && <p className="text-danger">{error}</p>}

        {ok && data && (
          <div className="space-y-5">
            {level !== "ok" && (
              <p
                role="alert"
                className={cn(
                  "rounded-md px-3 py-2",
                  level === "warning" ? "bg-warning-bg text-warning" : "bg-danger-bg text-danger",
                )}
              >
                {level === "danger"
                  ? "The database is almost full. New documents will fail to index when the limit is reached."
                  : `The database is above the warning level (${data.warn_percent}%). Remove documents that are not needed, or plan the move to a bigger database.`}
              </p>
            )}

            <div>
              <p className="text-base">
                <span className="text-2xl font-semibold tabular-nums">{formatMb(data.used_mb)}</span>{" "}
                <span className="text-muted-foreground">
                  of {data.limit_gb} GB used ({data.percent_used}%) — {formatMb(data.remaining_mb)} free
                </span>
              </p>
              <UsageBar data={data} />
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Where the space goes
                </h3>
                <ul className="space-y-2">
                  {data.breakdown.map((b) => (
                    <li key={b.key}>
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 break-words">{b.label}</span>
                        <span className="shrink-0 tabular-nums">
                          {formatMb(b.mb)} <span className="text-muted-foreground">({b.percent_of_used}%)</span>
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
                        <div className="h-full rounded-full bg-primary/70" style={{ width: `${b.percent_of_used}%` }} />
                      </div>
                      {b.key === "OTHER" && data.other_tables.length > 0 && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {data.other_tables.map((t) => `${t.name} ${formatMb(t.mb)}`).join(" · ")}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  How much more fits
                </h3>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
                  <dt className="text-muted-foreground">Chunks stored</dt>
                  <dd className="font-medium tabular-nums">{data.chunks.count.toLocaleString()}</dd>
                  <dt className="text-muted-foreground">Pages indexed</dt>
                  <dd className="font-medium tabular-nums">{data.chunks.pages_indexed.toLocaleString()}</dd>
                  <dt className="text-muted-foreground">Space per chunk</dt>
                  <dd className="font-medium tabular-nums">
                    {data.chunks.avg_bytes_per_chunk === null
                      ? "— (no chunks yet)"
                      : `${(data.chunks.avg_bytes_per_chunk / 1024).toFixed(1)} KB (text, vector and search index)`}
                  </dd>
                  <dt className="text-muted-foreground">Room for about</dt>
                  <dd className="font-medium tabular-nums">
                    {data.estimate.more_pages === null
                      ? "— (index a document first)"
                      : `${data.estimate.more_pages.toLocaleString()} more pages (${data.estimate.more_chunks?.toLocaleString()} chunks)`}
                  </dd>
                </dl>
                <p className="mt-3 text-xs text-muted-foreground">
                  An estimate: free space ÷ average space per chunk, then ÷ chunks per page
                  {data.chunks.chunks_per_page !== null ? ` (${data.chunks.chunks_per_page} now)` : ""}. Oracle
                  reserves space in blocks, so with little data the real room is larger than this number.
                  Only this application&apos;s own tables are counted.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
