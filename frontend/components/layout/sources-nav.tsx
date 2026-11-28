"use client";

import { useState } from "react";
import Link from "next/link";
import { Building2, ChevronDown, Lock } from "lucide-react";
import { FileIcon } from "@/components/ui/file-icon";
import { useLoad } from "@/hooks/use-load";
import { fileKindFromName, listMyChoices, type Choice } from "@/lib/api";
import { useChatSources } from "@/lib/chat-sources";
import { KNOWLEDGE_NAME, RECORDS_COMING_SOON, RECORDS_NAME } from "@/lib/source-names";
import type { SourceSelection } from "@/lib/types";
import { cn } from "@/lib/utils";

const LIST_SIZE = 50;
const SEARCH_FROM = 8; // a search box appears when there are more uploads than this

/** Every id of the user's own uploads (for "all except this one"), a page of 100 at a time. */
async function allUploadIds(): Promise<number[]> {
  const ids: number[] = [];
  for (let page = 1; ; page++) {
    const result = await listMyChoices("", page, 100);
    ids.push(...result.items.map((d) => d.doc_id));
    if (ids.length >= result.total || result.items.length === 0 || page >= 5) return ids;
  }
}

/**
 * The list under "My Uploads" in the left navigation: which of the user's own documents the open chat searches.
 * The boxes change the selection of the current chat.
 */
export function SourcesNav() {
  const { selection, change, uploadsVersion } = useChatSources();
  const [typed, setTyped] = useState("");
  const [query, setQuery] = useState("");
  const [timer, setTimer] = useState<ReturnType<typeof setTimeout> | null>(null);
  const list = useLoad(() => listMyChoices(query, 1, LIST_SIZE), `${query}|${uploadsVersion}`);
  const locked = change === null; // no chat page is open: nothing to change
  const mine = selection.my_uploads;

  function apply(next: SourceSelection) {
    change?.(next);
  }

  function type(value: string) {
    setTyped(value);
    if (timer) clearTimeout(timer);
    setTimer(setTimeout(() => setQuery(value.trim()), 250));
  }

  async function toggleDocument(id: number) {
    if (mine.mode === "all") {
      // "all" minus this one: the list may be longer than one page, so take every id
      const ids = (await allUploadIds()).filter((i) => i !== id);
      apply({ ...selection, my_uploads: { mode: ids.length ? "selected" : "none", doc_ids: ids } });
      return;
    }
    const current = mine.mode === "selected" ? mine.doc_ids : [];
    const next = current.includes(id) ? current.filter((i) => i !== id) : [...current, id];
    apply({ ...selection, my_uploads: { mode: next.length ? "selected" : "none", doc_ids: next } });
  }

  const items: Choice[] = list.data?.items ?? [];
  const total = list.data?.total ?? 0;
  const showSearch = total > SEARCH_FROM || query !== "";

  return (
    <div className="ml-3 border-l border-border pl-2 text-sm" aria-label="Sources searched by the chat">
      {locked && (
        <p className="px-2 pb-1 text-xs text-muted-foreground">Open the Chat page to choose what is searched.</p>
      )}

      <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 font-medium hover:bg-surface-muted">
        <input
          type="checkbox"
          disabled={locked}
          checked={mine.mode === "all"}
          ref={(el) => {
            if (el) el.indeterminate = mine.mode === "selected";
          }}
          onChange={() =>
            apply({ ...selection, my_uploads: mine.mode === "all" ? { mode: "none", doc_ids: [] } : { mode: "all", doc_ids: [] } })
          }
        />
        All my documents
      </label>

      {showSearch && (
        <input
          value={typed}
          onChange={(e) => type(e.target.value)}
          placeholder="Search my uploads"
          aria-label="Search my uploads"
          className="mx-2 mb-1 h-7 w-[calc(100%-1rem)] rounded border border-border bg-surface px-2 text-xs"
        />
      )}

      {list.error && <p role="alert" className="px-2 py-1 text-xs text-danger">{list.error}</p>}
      {list.data && items.length === 0 && (
        <p className="px-2 py-1 text-xs text-muted-foreground">
          {query ? "No upload matches." : "No uploads yet"}{" "}
          {!query && (
            <Link href="/uploads" className="font-medium text-primary underline underline-offset-2">
              Upload
            </Link>
          )}
        </p>
      )}
      {items.length > 0 && (
        <ul className="max-h-56 overflow-y-auto pr-1" aria-label="My documents">
          {items.map((d) => {
            const checked = mine.mode === "all" || (mine.mode === "selected" && mine.doc_ids.includes(d.doc_id));
            return (
              <li key={d.doc_id}>
                <label
                  title={d.file_name}
                  className={cn(
                    "flex cursor-pointer items-center gap-2 rounded px-2 py-1 hover:bg-surface-muted",
                    locked && "cursor-not-allowed opacity-60",
                  )}
                >
                  <input type="checkbox" disabled={locked} checked={checked} onChange={() => void toggleDocument(d.doc_id)} />
                  <FileIcon kind={fileKindFromName(d.file_name)} className="size-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{d.file_name}</span>
                  {d.origin === "CHAT" && (
                    <span className="shrink-0 rounded-full bg-info-bg px-1.5 text-[10px] font-medium text-info">From chat</span>
                  )}
                </label>
              </li>
            );
          })}
        </ul>
      )}
      {total > LIST_SIZE && (
        <p className="px-2 py-1 text-xs text-muted-foreground">Showing {LIST_SIZE} of {total}. Search to narrow the list.</p>
      )}
    </div>
  );
}

/** An on / off switch (role "switch"), for the Organization data group. */
function Switch({
  checked,
  disabled,
  onChange,
  label,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange?: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange?.(!checked)}
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-border transition-colors disabled:cursor-not-allowed",
        checked ? "bg-primary" : "bg-surface-muted",
      )}
    >
      <span
        className={cn(
          "inline-block size-3.5 rounded-full bg-white shadow transition-transform dark:bg-foreground",
          checked ? "translate-x-[1.125rem]" : "translate-x-0.5",
        )}
      />
    </button>
  );
}

/**
 * The second, separate group of the left navigation: "Organization data" (click the name or the chevron to show / hide).
 * Switches for the organization's own sources: the policies / SOPs / regulations / directives (all of them) and the
 * database records (coming soon). They change the selection of the open chat, like the boxes under My Uploads.
 */
export function OrganizationDataNav() {
  const { selection, change } = useChatSources();
  const [open, setOpen] = useState(true);
  const locked = change === null; // no chat page is open: nothing to change

  return (
    <div className="mt-2 border-t border-border pt-2">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="organization-data"
        className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm font-medium text-muted-foreground hover:bg-surface-muted hover:text-foreground"
      >
        <Building2 className="size-4 shrink-0" aria-hidden="true" />
        <span className="flex-1">Organization data</span>
        <ChevronDown className={cn("size-4 shrink-0 transition-transform", !open && "-rotate-90")} aria-hidden="true" />
      </button>
      {open && (
        <ul id="organization-data" className="mt-1 space-y-0.5 pl-3 pr-2 text-sm">
          {locked && <li className="px-2 pb-1 text-xs text-muted-foreground">Open the Chat page to choose what is searched.</li>}
          <li title={KNOWLEDGE_NAME} className="flex items-center gap-3 rounded px-2 py-1.5">
            <span className="min-w-0 flex-1 break-words leading-snug">{KNOWLEDGE_NAME}</span>
            <Switch
              label={KNOWLEDGE_NAME}
              checked={selection.knowledge.mode !== "none"}
              disabled={locked}
              onChange={(on) => change?.({ ...selection, knowledge: { mode: on ? "all" : "none", doc_ids: [] } })}
            />
          </li>
          <li title={RECORDS_COMING_SOON} className="flex items-center gap-3 rounded px-2 py-1.5 opacity-70">
            <span className="min-w-0 flex-1 break-words leading-snug">{RECORDS_NAME}</span>
            <Lock className="size-3.5 shrink-0" aria-label="Coming soon" />
            <Switch label={RECORDS_COMING_SOON} checked={false} disabled />
          </li>
        </ul>
      )}
    </div>
  );
}
