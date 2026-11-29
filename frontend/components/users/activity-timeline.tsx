"use client";

import { History, XCircle } from "lucide-react";
import { EventIcon } from "@/components/activity/event-icon";
import { EmptyState, ErrorNotice, LoadingRows } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { StatusPill } from "@/components/ui/status-badge";
import { useLoad } from "@/hooks/use-load";
import { useKeepPageInRange, useUrlList } from "@/hooks/use-url-list";
import { actionMeta, describeEvent } from "@/lib/audit-format";
import { getUserActivity } from "@/lib/auth-api";
import { formatDateTime, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";

/** What the user did and what was done to them, newest first, one page at a time. */
export function ActivityTimeline({ userId }: { userId: number }) {
  const url = useUrlList();
  const { page, pageSize } = url;
  const list = useLoad(() => getUserActivity(userId, page, pageSize), `activity-${userId}-${page}-${pageSize}`);
  useKeepPageInRange(list, page, pageSize, url.setPage);
  const data = list.data;

  if (list.error)
    return <ErrorNotice className="m-4" title="Could not load the activity" message={list.error} onRetry={list.reload} />;
  if (!data || (data.items.length === 0 && data.total > 0)) return <LoadingRows bare label="Loading activity" rows={4} />;
  if (data.total === 0)
    return <EmptyState icon={History} title="No activity yet" description="Actions of this user will appear here." />;

  return (
    <div>
      <ol className={cn("divide-y divide-border", list.switching && "opacity-60")} aria-busy={list.switching}>
        {data.items.map((e) => (
          <li key={e.audit_id} className="flex gap-3 px-4 py-3">
            <EventIcon action={e.action} success={e.success} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <p className="text-sm font-medium">
                  {actionMeta(e.action).label}
                  {!e.success && <StatusPill tone="danger" icon={XCircle} className="ml-2">Failed</StatusPill>}
                </p>
                <time dateTime={e.event_time} className="text-xs text-muted-foreground">
                  {[formatRelative(e.event_time), formatDateTime(e.event_time)].filter(Boolean).join(" · ")}
                </time>
              </div>
              {describeEvent(e) &&
                (e.action === "CHAT_QUESTION" ? (
                  <blockquote dir="auto" className="mt-1 break-words border-l-2 border-gold pl-3 text-left text-sm text-muted-foreground">
                    {describeEvent(e)}
                  </blockquote>
                ) : (
                  <p dir="auto" className="mt-0.5 break-words text-left text-sm text-muted-foreground">{describeEvent(e)}</p>
                ))}
              {e.ip_address && <p className="mt-0.5 text-xs text-muted-foreground">IP {e.ip_address}</p>}
            </div>
          </li>
        ))}
      </ol>
      <Pagination
        label="Pages of the activity"
        page={page}
        pageSize={pageSize}
        total={data.total}
        loading={list.switching}
        onPage={url.setPage}
        onPageSize={url.setPageSize}
      />
    </div>
  );
}
