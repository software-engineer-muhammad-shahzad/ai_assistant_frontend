"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { getStorageReport } from "@/lib/api";
import type { StorageReport } from "@/lib/types";

const RECHECK_MS = 10 * 60_000;

/** For administrators: a warning under the header when the database is above the warning level. */
export function StorageBanner() {
  const [report, setReport] = useState<StorageReport | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      getStorageReport()
        .then((r) => !cancelled && setReport(r))
        .catch(() => undefined); // a failed check must never disturb the page
    void load();
    const timer = setInterval(load, RECHECK_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  if (!report || !report.warning) return null;
  if (report.backend === "postgres") {
    return (
      <div
        role="alert"
        className="flex shrink-0 flex-wrap items-center justify-center gap-x-2 gap-y-1 border-b border-border bg-warning-bg px-4 py-1.5 text-center text-xs text-warning"
      >
        <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
        <span>
          {report.disk.available
            ? `Disk space is low: only ${report.disk.free_percent}% (${report.disk.free_gb} GB) is free where the database is stored (warning below ${report.warn_free_percent}%).`
            : "Disk space is low."}
        </span>
        <Link href="/status" className="font-medium underline underline-offset-2">
          See details
        </Link>
      </div>
    );
  }
  return (
    <div
      role="alert"
      className="flex shrink-0 flex-wrap items-center justify-center gap-x-2 gap-y-1 border-b border-border bg-warning-bg px-4 py-1.5 text-center text-xs text-warning"
    >
      <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
      <span>
        Database storage is {report.percent_used}% full ({report.used_mb.toLocaleString()} MB of {report.limit_gb} GB;
        the warning level is {report.warn_percent}%).
      </span>
      <Link href="/status" className="font-medium underline underline-offset-2">
        See details
      </Link>
    </div>
  );
}
