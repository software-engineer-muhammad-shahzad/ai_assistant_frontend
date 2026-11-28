"use client";

import { AlertTriangle, CheckCircle2, HardDrive, HelpCircle } from "lucide-react";
import { Card, Skeleton } from "@/components/ui/card";
import type { PostgresStorageReport } from "@/lib/types";
import { cn } from "@/lib/utils";

const mb = (value: number) => (value >= 1024 ? `${(value / 1024).toFixed(2)} GB` : value >= 100 ? `${value.toFixed(0)} MB` : `${value.toFixed(1)} MB`);

/**
 * PostgreSQL has no size limit (that is Oracle Free), so this card shows the size of the database and, above all, how much of
 * the disk that holds the PostgreSQL data folder is still free.
 */
export function PostgresStorageCard({
  state,
}: {
  state: { data: PostgresStorageReport | null; loading: boolean; error: string | null };
}) {
  const { data, loading, error } = state;
  const ok = !loading && !error && data !== null;
  const disk = data?.disk;
  const known = ok && disk?.available === true;
  const level = !ok ? "problem" : !known ? "unknown" : data.warning ? "warning" : "ok";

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
              <code>GET /admin/storage</code> — PostgreSQL has no size limit: watch the free disk space
            </p>
          </div>
        </div>
        {loading ? (
          <Skeleton className="h-6 w-24 rounded-full" />
        ) : (
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
              level === "ok" && "bg-success-bg text-success",
              level === "warning" && "bg-warning-bg text-warning",
              level === "unknown" && "bg-surface-muted text-muted-foreground",
              level === "problem" && "bg-danger-bg text-danger",
            )}
          >
            {level === "ok" ? <CheckCircle2 className="size-3.5" aria-hidden="true" /> : level === "unknown" ? <HelpCircle className="size-3.5" aria-hidden="true" /> : <AlertTriangle className="size-3.5" aria-hidden="true" />}
            {level === "ok" ? "OK" : level === "warning" ? "Low disk space" : level === "unknown" ? "Disk unknown" : "Problem"}
          </span>
        )}
      </div>

      <div className="mt-4 border-t border-border pt-4 text-sm" aria-live="polite">
        {loading && (
          <div className="space-y-2" aria-busy="true">
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-3 w-full" />
          </div>
        )}
        {error && <p className="text-danger">{error}</p>}

        {ok && data && (
          <div className="space-y-5">
            {data.warning && disk?.available && (
              <p role="alert" className="rounded-md bg-warning-bg px-3 py-2 text-warning">
                Only {disk.free_percent}% of the disk ({disk.free_gb} GB) is free. The warning level is {data.warn_free_percent}%.
                Free some space or add disk before the database stops.
              </p>
            )}

            <div>
              <p className="text-base">
                <span className="text-2xl font-semibold tabular-nums">{mb(data.used_mb)}</span>{" "}
                <span className="text-muted-foreground">database size</span>
              </p>
              {disk?.available ? (
                <div className="mt-3">
                  <div
                    role="progressbar"
                    aria-label="Disk space used"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={disk.used_percent}
                    aria-valuetext={`${disk.free_percent}% of the disk is free`}
                    className="relative h-3 w-full overflow-hidden rounded-full bg-surface-muted"
                  >
                    <div
                      className={cn("h-full rounded-full", data.warning ? "bg-warning" : "bg-success")}
                      style={{ width: `${Math.min(100, disk.used_percent)}%` }}
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-y-0 w-px bg-foreground/50"
                      style={{ left: `${100 - data.warn_free_percent}%` }}
                      title={`Warning when less than ${data.warn_free_percent}% is free`}
                    />
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {disk.free_gb} GB free of {disk.total_gb} GB ({disk.free_percent}% free) — warning below {data.warn_free_percent}% · {disk.path}
                  </p>
                </div>
              ) : (
                <p className="mt-2 text-xs text-muted-foreground">{disk?.note ?? "The disk space cannot be measured."}</p>
              )}
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Where the space goes</h3>
                <ul className="space-y-2">
                  {data.breakdown.map((b) => (
                    <li key={b.key}>
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 break-words">{b.label}</span>
                        <span className="shrink-0 tabular-nums">
                          {mb(b.mb)} <span className="text-muted-foreground">({b.percent_of_used}%)</span>
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
                        <div className="h-full rounded-full bg-primary/70" style={{ width: `${b.percent_of_used}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Largest tables</h3>
                <ul className="space-y-1">
                  {data.largest_tables.map((t) => (
                    <li key={t.name} className="flex justify-between gap-3">
                      <code>{t.name}</code>
                      <span className="tabular-nums">{mb(t.mb)}</span>
                    </li>
                  ))}
                </ul>
                <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
                  <dt className="text-muted-foreground">Chunk text</dt>
                  <dd className="font-medium tabular-nums">{mb(data.chunk_detail.table_mb)}</dd>
                  <dt className="text-muted-foreground">Vector index (HNSW)</dt>
                  <dd className="font-medium tabular-nums">{mb(data.chunk_detail.vector_index_mb)}</dd>
                  <dt className="text-muted-foreground">Keyword index (GIN)</dt>
                  <dd className="font-medium tabular-nums">{mb(data.chunk_detail.keyword_index_mb)}</dd>
                  <dt className="text-muted-foreground">Chunks / pages</dt>
                  <dd className="font-medium tabular-nums">
                    {data.chunks.count.toLocaleString()} / {data.chunks.pages_indexed.toLocaleString()}
                  </dd>
                  <dt className="text-muted-foreground">Room on the disk for about</dt>
                  <dd className="font-medium tabular-nums">
                    {data.estimate.more_pages === null ? "—" : `${data.estimate.more_pages.toLocaleString()} more pages`}
                  </dd>
                </dl>
              </div>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
