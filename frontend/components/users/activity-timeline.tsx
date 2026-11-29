"use client";

import { History } from "lucide-react";
import { EventIcon } from "@/components/activity/event-icon";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorNotice } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { useLoad } from "@/hooks/use-load";
import { useKeepPageInRange, useUrlList } from "@/hooks/use-url-list";
import { actionMeta, describeEvent } from "@/lib/audit-format";
import { getUserActivity } from "@/lib/auth-api";
import { cn, formatDateTime } from "@/lib/utils";

/** What the user did and what was done to them, newest first, one page at a time. */
export function ActivityTimeline({ userId }: { userId: number }) {
  const url = useUrlList();
  const { page, pageSize } = url;
  const list = useLoad(() => getUserActivity(userId, page, pageSize), `activity-${userId}-${page}-${pageSize}`);
  useKeepPageInRange(list, page, pageSize, url.setPage);
  const data = list.data;

  if (list.error)
    return (
      <ErrorNotice
        title="Could not load the activity"
        message={list.error}
        action={<Button variant="secondary" size="sm" onClick={list.reload}>Try again</Button>}
      />
    );
  if (!data || (data.items.length === 0 && data.total > 0))
    return <p className="p-6 text-sm text-muted-foreground" role="status">Loading…</p>;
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
