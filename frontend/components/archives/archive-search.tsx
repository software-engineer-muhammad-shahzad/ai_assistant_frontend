"use client";

import { useEffect, useState } from "react";
import { Eye, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, ErrorNotice } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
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
import { cn, formatDateTime } from "@/lib/utils";
import { EventIcon } from "@/components/activity/event-icon";

interface Applied {
  type: ArchiveType;
  user: string;
  action: string;
  dateFrom: string;
  dateTo: string;
}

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
        date_from: applied.dateFrom || undefined,
        date_to: applied.dateTo || undefined,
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
        <div>
          <label htmlFor="s-type" className="mb-1 block text-xs font-medium text-muted-foreground">Type</label>
          <Select id="s-type" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as ArchiveType })}>
            <option value="audit">Activity log</option>
            <option value="chats">Chats</option>
          </Select>
        </div>
        <div className="min-w-44 flex-1">
          <label htmlFor="s-user" className="mb-1 block text-xs font-medium text-muted-foreground">User (employee no. or name)</label>
          <Input id="s-user" value={form.user} onChange={(e) => setForm({ ...form, user: e.target.value })} placeholder="e.g. e1001" />
        </div>
        {form.type === "audit" && (
          <div>
            <label htmlFor="s-action" className="mb-1 block text-xs font-medium text-muted-foreground">Action</label>
            <Select id="s-action" value={form.action} onChange={(e) => setForm({ ...form, action: e.target.value })}>
              <option value="">All actions</option>
              {ACTIONS.map((a) => (
                <option key={a} value={a}>{actionMeta(a).label}</option>
              ))}
            </Select>
          </div>
        )}
        <div>
          <label htmlFor="s-from" className="mb-1 block text-xs font-medium text-muted-foreground">From</label>
          <Input id="s-from" type="date" value={form.dateFrom} onChange={(e) => setForm({ ...form, dateFrom: e.target.value })} />
        </div>
        <div>
          <label htmlFor="s-to" className="mb-1 block text-xs font-medium text-muted-foreground">To</label>
          <Input id="s-to" type="date" value={form.dateTo} onChange={(e) => setForm({ ...form, dateTo: e.target.value })} />
        </div>
        <Button type="submit" disabled={searching}>
          {searching ? <Loader2 className="animate-spin" /> : <Search />} Search
        </Button>
      </form>

      {result.error && (
        <ErrorNotice
          title="The search failed"
          message={result.error}
          action={<Button variant="secondary" size="sm" onClick={result.reload}>Try again</Button>}
        />
      )}

      {applied && !data && !result.error && (
        <Card className="space-y-3 p-4" aria-busy="true" aria-label="Searching">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-10" />)}
        </Card>
      )}

      {applied && data && (
        <Card className="overflow-hidden">
          {data.items.length === 0 && data.total > 0 ? (
            <p className="p-6 text-sm text-muted-foreground" role="status">Loading…</p>
          ) : data.items.length === 0 ? (
            <EmptyState icon={Search} title="Nothing found in the archives" description="Try other filters, or check that the month was archived." />
          ) : (
            <>
              <div className={cn("overflow-x-auto", result.switching && "opacity-60")} aria-busy={result.switching}>
                {data.type === "audit" ? (
                  <table className="w-full min-w-[800px] text-sm">
                    <caption className="sr-only">Archived activity</caption>
                    <thead>
                      <tr className="border-b border-border bg-surface-muted text-left text-muted-foreground">
                        <th scope="col" className="px-4 py-2.5 font-medium">Time</th>
                        <th scope="col" className="px-4 py-2.5 font-medium">User</th>
                        <th scope="col" className="px-4 py-2.5 font-medium">Action</th>
                        <th scope="col" className="px-4 py-2.5 font-medium">Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(data.items as ArchivedAuditHit[]).map((e) => (
                        <tr key={e.audit_id} className="border-b border-border align-top last:border-0">
                          <td className="whitespace-nowrap px-4 py-3">{formatDateTime(e.event_time)}</td>
                          <td className="px-4 py-3">
                            <span className="font-medium">{e.full_name || e.username || "—"}</span>
                            {e.username && e.full_name && <p className="text-xs text-muted-foreground">{e.username}</p>}
                          </td>
                          <td className="px-4 py-3">
                            <span className="flex items-center gap-2 whitespace-nowrap">
                              <EventIcon action={e.action} success={e.success} />
                              {actionMeta(e.action).label}
                            </span>
                          </td>
                          <td dir="auto" className="max-w-md break-words px-4 py-3 text-muted-foreground">{describeEvent(e) || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full min-w-[700px] text-sm">
                    <caption className="sr-only">Archived chats</caption>
                    <thead>
                      <tr className="border-b border-border bg-surface-muted text-left text-muted-foreground">
                        <th scope="col" className="px-4 py-2.5 font-medium">Last used</th>
                        <th scope="col" className="px-4 py-2.5 font-medium">User</th>
                        <th scope="col" className="px-4 py-2.5 font-medium">Chat</th>
                        <th scope="col" className="px-4 py-2.5 font-medium">Questions</th>
                        <th scope="col" className="px-4 py-2.5 font-medium"><span className="sr-only">View</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {(data.items as ArchivedChatHit[]).map((c) => (
                        <tr key={`${c.month}-${c.session_id}`} className="border-b border-border align-top last:border-0">
                          <td className="whitespace-nowrap px-4 py-3">{formatDateTime(c.updated_at)}</td>
                          <td className="px-4 py-3">
                            <span className="font-medium">{c.user.full_name}</span>
                            <p className="text-xs text-muted-foreground">{c.user.employee_no}</p>
                          </td>
                          <td dir="auto" className="max-w-md break-words px-4 py-3">{c.title}</td>
                          <td className="px-4 py-3 tabular-nums">{c.questions}</td>
                          <td className="px-4 py-3">
                            <Button size="sm" variant="secondary" onClick={() => setViewing({ month: c.month, id: c.session_id })}>
                              <Eye /> View
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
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
      <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
        <DialogTitle>{ready && chat ? chat.title : "Archived chat"}</DialogTitle>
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
        {ready && error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}
        {ready && chat && !error && (
          <ol className="mt-4 space-y-4">
            {chat.messages.map((m) => (
              <li key={m.message_id} className={m.role === "user" ? "ml-8" : "mr-8"}>
                <div className={m.role === "user" ? "rounded-lg bg-accent px-3 py-2 text-accent-foreground" : "rounded-lg border border-border bg-surface px-3 py-2"}>
                  <p className="mb-1 text-xs text-muted-foreground">
                    {m.role === "user" ? "Question" : "Answer"} · {formatDateTime(m.created_at)}
                  </p>
                  {m.role === "user" ? <p dir="auto" className="whitespace-pre-wrap text-sm">{m.content}</p> : <Markdown>{m.content}</Markdown>}
                  {m.search_query && <p className="mt-1 text-xs text-muted-foreground">Searched as: {m.search_query}</p>}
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
