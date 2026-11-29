"use client";

import { useEffect, useState } from "react";
import { Eye, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, ErrorNotice, LoadingRows } from "@/components/ui/empty-state";
import { Field, FormError } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { DataTable, Td, Th, Truncate } from "@/components/ui/table";
import { Markdown } from "@/components/chat/markdown";
import { useLoad } from "@/hooks/use-load";
import { oneOf, useKeepPageInRange, useUrlList } from "@/hooks/use-url-list";
import {
  searchArchives,
  viewArchivedChat,
  type ArchivedAuditHit,
  type ArchivedChat,
  type ArchivedChatHit,
  type ArchiveType,
} from "@/lib/archives-api";
import { ACTIONS, actionMeta, describeEvent } from "@/lib/audit-format";
import { dayRange, formatDateTime, formatNumber } from "@/lib/format";
import { EventIcon } from "@/components/activity/event-icon";

interface Applied {
  type: ArchiveType;
  user: string;
  action: string;
  dateFrom: string;
  dateTo: string;
}

const FILTER_LABEL = "mb-1 text-xs text-muted-foreground";
const NOTHING: Applied = { type: "audit", user: "", action: "", dateFrom: "", dateTo: "" };

/** Searches the archive FILES directly (nothing is copied back into the database). */
export function ArchiveSearchPanel() {
  const url = useUrlList("s_"); // the archive search in the address: ?s_type=audit&s_user=...&s_page=2
  const { page, pageSize } = url;
  const type = oneOf<ArchiveType>(url.get("type"), ["audit", "chats"]);
  // Nothing is searched until the button is pressed (then the type is in the address).
  const applied: Applied | null = type
    ? { type, user: url.get("user"), action: url.get("action"), dateFrom: url.get("from"), dateTo: url.get("to") }
    : null;
  const appliedKey = JSON.stringify(applied);
  const [form, setForm] = useState<Applied>(applied ?? NOTHING);
  const [shownFor, setShownFor] = useState(appliedKey);
  if (appliedKey !== shownFor) {
    setShownFor(appliedKey); // Back or reload: the boxes follow the address
    setForm(applied ?? NOTHING);
  }
  const [viewing, setViewing] = useState<{ month: string; id: number } | null>(null);

  const result = useLoad(
    async () => {
      if (!applied) return null;
      const found = await searchArchives<ArchivedAuditHit | ArchivedChatHit>({
        type: applied.type,
        user: applied.user.trim() || undefined,
        action: applied.type === "audit" ? applied.action || undefined : undefined,
        ...dayRange(applied.dateFrom, applied.dateTo), // Pakistan days, like the times in the table
        page,
        page_size: pageSize,
      });
      return { ...found, type: applied.type }; // the table is drawn for the type that was found
    },
    JSON.stringify([applied, page, pageSize]),
  );
  useKeepPageInRange(result, page, pageSize, url.setPage);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    url.set({
      type: form.type,
      user: form.user.trim(),
      action: form.type === "audit" ? form.action : "",
      from: form.dateFrom,
      to: form.dateTo,
    });
  }

  const data = result.data;
  const searching = applied !== null && (result.loading || (!data && !result.error));

  return (
    <section aria-labelledby="archive-search-title" className="mt-8">
      <h2 id="archive-search-title" className="text-base font-semibold">Search archived history</h2>
      <p className="mb-3 text-sm text-muted-foreground">
        Looks inside the archive files, including months that were already deleted from the database.
      </p>

      <form onSubmit={submit} className="mb-4 flex flex-wrap items-end gap-3">
        <Field label="Type" htmlFor="s-type" className="w-36" labelClassName={FILTER_LABEL}>
          <Select id="s-type" className="w-full px-2" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as ArchiveType })}>
            <option value="audit">Activity log</option>
            <option value="chats">Chats</option>
          </Select>
        </Field>
        <Field label="User (employee no. or name)" htmlFor="s-user" className="min-w-40 flex-1" labelClassName={FILTER_LABEL}>
          <Input id="s-user" dir="auto" value={form.user} onChange={(e) => setForm({ ...form, user: e.target.value })} placeholder="e.g. e1001" />
        </Field>
        {form.type === "audit" && (
          <Field label="Action" htmlFor="s-action" className="w-52" labelClassName={FILTER_LABEL}>
            <Select id="s-action" className="w-full px-2" value={form.action} onChange={(e) => setForm({ ...form, action: e.target.value })}>
              <option value="">All actions</option>
              {ACTIONS.map((a) => (
                <option key={a} value={a}>{actionMeta(a).label}</option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="From" htmlFor="s-from" className="w-36" labelClassName={FILTER_LABEL}>
          <Input id="s-from" className="w-full px-2" type="date" value={form.dateFrom} onChange={(e) => setForm({ ...form, dateFrom: e.target.value })} />
        </Field>
        <Field label="To" htmlFor="s-to" className="w-36" labelClassName={FILTER_LABEL}>
          <Input id="s-to" className="w-full px-2" type="date" value={form.dateTo} onChange={(e) => setForm({ ...form, dateTo: e.target.value })} />
        </Field>
        <Button type="submit" disabled={searching}>
          {searching ? <Loader2 className="animate-spin" /> : <Search />} Search
        </Button>
      </form>

      {result.error && <ErrorNotice className="mb-4" title="The search failed" message={result.error} onRetry={result.reload} />}
      {applied && !data && !result.error && <LoadingRows label="Searching" rows={3} />}

      {applied && data && (
        <Card className="overflow-clip">
          {data.items.length === 0 && data.total > 0 ? (
            <p className="p-6 text-sm text-muted-foreground" role="status">Loading…</p>
          ) : data.items.length === 0 ? (
            <EmptyState icon={Search} title="Nothing found in the archives" description="Try other filters, or check that the month was archived." />
          ) : (
            <>
              {data.type === "audit" ? (
                <DataTable
                  key="audit"
                  caption="Archived activity"
                  minWidth={720}
                  busy={result.switching}
                  head={
                    <>
                      <Th>Time</Th>
                      <Th>User</Th>
                      <Th>Action</Th>
                      <Th>Details</Th>
                    </>
                  }
                >
                  {(data.items as ArchivedAuditHit[]).map((e) => (
                    <tr key={e.audit_id}>
                      <Td className="whitespace-nowrap">{formatDateTime(e.event_time)}</Td>
                      <Td>
                        <Truncate text={e.full_name || e.username || "—"} className="max-w-[12rem] font-medium" />
                        {e.username && e.full_name && <span className="block text-xs text-muted-foreground">{e.username}</span>}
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
                    </tr>
                  ))}
                </DataTable>
              ) : (
                <DataTable
                  key="chats"
                  caption="Archived chats"
                  minWidth={640}
                  busy={result.switching}
                  head={
                    <>
                      <Th>Last used</Th>
                      <Th>User</Th>
                      <Th className="w-full">Chat</Th>
                      <Th numeric>Questions</Th>
                      <Th numeric><span className="sr-only">View</span></Th>
                    </>
                  }
                >
                  {(data.items as ArchivedChatHit[]).map((c) => (
                    <tr key={`${c.month}-${c.session_id}`}>
                      <Td className="whitespace-nowrap">{formatDateTime(c.updated_at)}</Td>
                      <Td>
                        <Truncate text={c.user.full_name} className="max-w-[12rem] font-medium" />
                        <span className="block text-xs text-muted-foreground">{c.user.employee_no}</span>
                      </Td>
                      <Td><Truncate text={c.title} className="max-w-[22rem]" /></Td>
                      <Td numeric>{formatNumber(c.questions)}</Td>
                      <Td numeric>
                        <Button size="sm" variant="secondary" onClick={() => setViewing({ month: c.month, id: c.session_id })}>
                          <Eye /> View
                        </Button>
                      </Td>
                    </tr>
                  ))}
                </DataTable>
              )}
              {data.truncated && (
                <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">
                  Only the first matches are shown. Narrow the search with a user or dates.
                </p>
              )}
              <Pagination
                label="Pages of the search results"
                page={page}
                pageSize={pageSize}
                total={data.total}
                loading={result.switching}
                onPage={url.setPage}
                onPageSize={url.setPageSize}
              />
            </>
          )}
        </Card>
      )}

      <ChatViewer target={viewing} onClose={() => setViewing(null)} />
    </section>
  );
}

/** One old conversation, with its answers, sources and follow-up questions. */
function ChatViewer({ target, onClose }: { target: { month: string; id: number } | null; onClose: () => void }) {
  const [chat, setChat] = useState<ArchivedChat | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const wanted = target ? `${target.month}/${target.id}` : null;

  useEffect(() => {
    if (!target) return;
    let cancelled = false;
    viewArchivedChat(target.month, target.id)
      .then((c) => {
        if (cancelled) return;
        setChat(c);
        setError(null);
        setLoadedFor(`${target.month}/${target.id}`);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : "Could not open this chat.");
        setLoadedFor(`${target.month}/${target.id}`);
      });
    return () => {
      cancelled = true;
    };
  }, [target]);

  const ready = loadedFor === wanted;
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogTitle dir="auto">{ready && chat ? chat.title : "Archived chat"}</DialogTitle>
        <DialogDescription>
          {ready && chat
            ? `${chat.user.full_name} (${chat.user.employee_no})${chat.user.department ? `, ${chat.user.department}` : ""} · last used ${formatDateTime(chat.updated_at)}`
            : "Read from the archive file"}
        </DialogDescription>
        {!ready && !error && (
          <div className="mt-4 space-y-3" aria-busy="true" aria-label="Loading chat">
            <Skeleton className="h-10" />
            <Skeleton className="h-24" />
          </div>
        )}
        {ready && <FormError message={error} className="mt-4" />}
        {ready && chat && !error && (
          <ol className="mt-4 space-y-4">
            {chat.messages.map((m) => (
              <li key={m.message_id} className={m.role === "user" ? "ml-8" : "mr-8"}>
                <div className={m.role === "user" ? "rounded-lg bg-bubble px-3 py-2 text-bubble-foreground" : "rounded-lg border border-border bg-surface px-3 py-2"}>
                  <p className={m.role === "user" ? "mb-1 text-xs opacity-90" : "mb-1 text-xs text-muted-foreground"}>
                    {m.role === "user" ? "Question" : "Answer"} · {formatDateTime(m.created_at)}
                  </p>
                  {m.role === "user" ? <p dir="auto" className="whitespace-pre-wrap text-sm">{m.content}</p> : <Markdown>{m.content}</Markdown>}
                  {m.search_query && <p className={m.role === "user" ? "mt-1 text-xs opacity-90" : "mt-1 text-xs text-muted-foreground"}>Searched as: {m.search_query}</p>}
                  {m.sources.length > 0 && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      Sources: {m.sources.map((s) => `${s.file_name ?? "?"}${s.page_number ? ` p. ${s.page_number}` : ""}`).join(" · ")}
                    </p>
                  )}
                  {m.followups.length > 0 && (
                    <p dir="auto" className="mt-1 text-xs text-muted-foreground">Suggested: {m.followups.join(" · ")}</p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </DialogContent>
    </Dialog>
  );
}
