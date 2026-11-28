"use client";

import { useEffect, useState } from "react";
import { History, Loader2 } from "lucide-react";
import { EventIcon } from "@/components/activity/event-icon";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorNotice } from "@/components/ui/empty-state";
import { actionMeta, describeEvent } from "@/lib/audit-format";
import { getUserActivity } from "@/lib/auth-api";
import type { AuditEvent } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

const PAGE_SIZE = 20;

/** Newest first. "Load more" adds the next page below. */
export function ActivityTimeline({ userId }: { userId: number }) {
  const [items, setItems] = useState<AuditEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loaded, setLoaded] = useState(0); // the page that has arrived
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const loading = loaded < page && !error;

  useEffect(() => {
    let cancelled = false;
    getUserActivity(userId, page, PAGE_SIZE)
      .then((res) => {
        if (cancelled) return;
        setItems((prev) => (page === 1 ? res.items : [...prev, ...res.items]));
        setTotal(res.total);
        setLoaded(page);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not load the activity.");
      });
    return () => {
      cancelled = true;
    };
  }, [userId, page, attempt]);

  if (error)
    return (
      <ErrorNotice
        title="Could not load the activity"
        message={error}
        action={<Button variant="secondary" size="sm" onClick={() => { setError(null); setAttempt((n) => n + 1); }}>Try again</Button>}
      />
    );
  if (loaded === 0) return <p className="p-6 text-sm text-muted-foreground" role="status">Loading…</p>;
  if (items.length === 0)
    return <EmptyState icon={History} title="No activity yet" description="Actions of this user will appear here." />;

  return (
    <div>
      <ol className="divide-y divide-border">
        {items.map((e) => (
          <li key={e.audit_id} className="flex gap-3 px-4 py-3">
            <EventIcon action={e.action} success={e.success} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <p className="text-sm font-medium">
                  {actionMeta(e.action).label}
                  {!e.success && <span className="ml-2 rounded-full bg-danger-bg px-2 py-0.5 text-xs text-danger">Failed</span>}
                </p>
                <time dateTime={e.event_time} className="text-xs text-muted-foreground">{formatDateTime(e.event_time)}</time>
              </div>
              {describeEvent(e) &&
                (e.action === "CHAT_QUESTION" ? (
                  <blockquote className="mt-1 break-words border-l-2 border-border pl-3 text-sm text-muted-foreground">
                    {describeEvent(e)}
                  </blockquote>
                ) : (
                  <p className="mt-0.5 break-words text-sm text-muted-foreground">{describeEvent(e)}</p>
                ))}
              {e.ip_address && <p className="mt-0.5 text-xs text-muted-foreground">IP {e.ip_address}</p>}
            </div>
          </li>
        ))}
      </ol>
      <div className="flex items-center justify-between border-t border-border px-4 py-3 text-sm text-muted-foreground">
        <span>Showing {items.length} of {total}</span>
        {items.length < total && (
          <Button variant="secondary" size="sm" disabled={loading} onClick={() => setPage((p) => p + 1)}>
            {loading && <Loader2 className="animate-spin" />} Load more
          </Button>
        )}
      </div>
    </div>
  );
}
