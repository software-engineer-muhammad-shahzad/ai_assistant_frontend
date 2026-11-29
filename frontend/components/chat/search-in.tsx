"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, Lock, Search, X } from "lucide-react";
import { FileIcon } from "@/components/ui/file-icon";
import { Badge } from "@/components/ui/status-badge";
import { useLoad } from "@/hooks/use-load";
import { fileKindFromName, listMyChoices, type Choice } from "@/lib/api";
import { describeSelection, shortSelection } from "@/lib/chat-sources";
import { KNOWLEDGE_NAME, MY_DOCUMENTS_NAME, RECORDS_COMING_SOON, RECORDS_NAME } from "@/lib/source-names";
import { selectionIsEmpty, type SourceSelection } from "@/lib/types";
import { cn } from "@/lib/utils";

const LIST_SIZE = 50;
const SEARCH_FROM = 8; // a search box appears when there are more uploads than this

/** The first `pages` pages of the user's uploads that can be chosen. */
async function firstChoices(query: string, pages: number): Promise<{ items: Choice[]; total: number }> {
  const results = await Promise.all(Array.from({ length: pages }, (_, i) => listMyChoices(query, i + 1, LIST_SIZE)));
  return { items: results.flatMap((r) => r.items), total: results[0].total };
}

/** Every id of the user's own uploads (for "all except this one"), a page of 100 at a time. */
async function allUploadIds(): Promise<number[]> {
  const ids: number[] = [];
  for (let page = 1; ; page++) {
    const result = await listMyChoices("", page, 100);
    ids.push(...result.items.map((d) => d.doc_id));
    if (ids.length >= result.total || result.items.length === 0 || page >= 5) return ids;
  }
}

interface PanelProps {
  selection: SourceSelection;
  onChange: (next: SourceSelection) => void;
  /** Changes when the list of uploads may have changed (a file was attached). */
  refreshKey: string;
}

/** My documents: "all of them" or the ticked ones. */
function MyDocuments({ selection, onChange, refreshKey }: PanelProps) {
  const [typed, setTyped] = useState("");
  const [query, setQuery] = useState("");
  const [timer, setTimer] = useState<ReturnType<typeof setTimeout> | null>(null);
  const [more, setMore] = useState({ query: "", pages: 1 }); // "Load more" pressed for this search
  const pages = more.query === query ? more.pages : 1;
  const list = useLoad(() => firstChoices(query, pages), `${query}|${pages}|${refreshKey}`);
  const mine = selection.my_uploads;

  function type(value: string) {
    setTyped(value);
    if (timer) clearTimeout(timer);
    setTimer(setTimeout(() => setQuery(value.trim()), 250));
  }

  async function toggleDocument(id: number) {
    if (mine.mode === "all") {
      // "all" minus this one: the list may be longer than one page, so take every id
      const ids = (await allUploadIds()).filter((i) => i !== id);
      onChange({ ...selection, my_uploads: { mode: ids.length ? "selected" : "none", doc_ids: ids } });
      return;
    }
    const current = mine.mode === "selected" ? mine.doc_ids : [];
    const next = current.includes(id) ? current.filter((i) => i !== id) : [...current, id];
    onChange({ ...selection, my_uploads: { mode: next.length ? "selected" : "none", doc_ids: next } });
  }

  const items: Choice[] = list.data?.items ?? [];
  const total = list.data?.total ?? 0;
  const showSearch = total > SEARCH_FROM || query !== "";

  return (
    <fieldset>
      <legend className="sr-only">{MY_DOCUMENTS_NAME}</legend>
      <label className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 font-semibold hover:bg-surface-muted">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={mine.mode === "all"}
          ref={(el) => {
            if (el) el.indeterminate = mine.mode === "selected";
          }}
          onChange={() =>
            onChange({ ...selection, my_uploads: mine.mode === "all" ? { mode: "none", doc_ids: [] } : { mode: "all", doc_ids: [] } })
          }
        />
        All my documents
      </label>

      {showSearch && (
        <div className="relative mx-2 mb-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            value={typed}
            onChange={(e) => type(e.target.value)}
            placeholder="Search my uploads"
            aria-label="Search my uploads"
            className="h-9 w-full rounded-md border border-control-border bg-surface pl-8 pr-2 text-sm placeholder:text-muted-foreground"
          />
        </div>
      )}

      {list.error && <p role="alert" className="px-2 py-1 text-sm text-danger">{list.error}</p>}
      {list.data && items.length === 0 && (
        <p className="px-2 py-1 text-sm text-muted-foreground">
          {query ? "No upload matches." : "No uploads yet."}{" "}
          {!query && (
            <Link href="/uploads" className="font-medium text-primary underline underline-offset-2">
              Upload
            </Link>
          )}
        </p>
      )}
      {items.length > 0 && (
        <ul className="relative max-h-48 overflow-y-auto pl-5" aria-label={MY_DOCUMENTS_NAME}>
          {items.map((d) => {
            const checked = mine.mode === "all" || (mine.mode === "selected" && mine.doc_ids.includes(d.doc_id));
            return (
              <li key={d.doc_id}>
                <label title={d.file_name} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-surface-muted">
                  <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={checked} onChange={() => void toggleDocument(d.doc_id)} />
                  <FileIcon kind={fileKindFromName(d.file_name)} className="size-4 shrink-0" />
                  <span dir="auto" className="min-w-0 flex-1 truncate">{d.file_name}</span>
                  {d.origin === "CHAT" && (
                    <Badge tone="info" className="shrink-0">From chat</Badge>
                  )}
                </label>
              </li>
            );
          })}
        </ul>
      )}
      {total > items.length && (
        <p className="flex flex-wrap items-center gap-x-3 px-2 py-1 text-xs text-muted-foreground">
          Showing {items.length} of {total}.
          <button
            type="button"
            disabled={list.loading}
            onClick={() => setMore({ query, pages: pages + 1 })}
            className="font-medium text-primary underline underline-offset-2 disabled:opacity-60"
          >
            {list.loading ? "Loading…" : "Load more"}
          </button>
        </p>
      )}
    </fieldset>
  );
}

/** An on / off switch (role "switch"). */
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
        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-60",
        checked ? "border-primary bg-primary" : "border-control-border bg-surface-muted",
      )}
    >
      <span
        className={cn(
          "inline-block size-4 rounded-full shadow transition-transform",
          checked ? "translate-x-[1.5rem] bg-primary-foreground" : "translate-x-1 bg-control-border",
        )}
      />
    </button>
  );
}

/**
 * "Searching in: All documents": a button next to the message box that opens the choices of this chat:
 * My documents (with the file list), the organization's policies / SOPs, and the database records (coming soon).
 */
export function SearchIn(props: PanelProps) {
  const { selection, onChange } = props;
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const nothing = selectionIsEmpty(selection);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div
      ref={box}
      className="relative min-w-0"
      onBlur={(e) => {
        // Tabbing out of the panel closes it.
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false);
      }}
    >
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={panelId}
        title={describeSelection(selection) || "Nothing selected"}
        className={cn(
          "inline-flex max-w-full items-center gap-2 rounded-full border bg-surface px-3.5 py-1 text-sm hover:bg-surface-muted",
          nothing ? "border-danger text-danger" : "border-control-border",
        )}
      >
        <Search className="size-4 shrink-0" aria-hidden="true" />
        <span className="truncate">
          Searching in: <span className="font-semibold">{shortSelection(selection)}</span>
        </span>
        <ChevronDown className={cn("size-4 shrink-0 transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Search in"
          className="absolute bottom-full left-0 z-30 mb-2 max-h-[min(60dvh,28rem)] w-[min(26rem,calc(100vw-2rem))] overflow-y-auto rounded-lg border border-control-border bg-surface p-3 text-sm shadow-xl"
        >
          <div className="flex items-center justify-between gap-2 pb-1">
            <h2 className="px-2 font-semibold">Search in</h2>
            <button
              type="button"
              aria-label="Close"
              onClick={() => {
                setOpen(false);
                button.current?.focus();
              }}
              className="rounded-md p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          <MyDocuments {...props} />

          <ul className="mt-2 border-t border-border pt-2">
            <li className="flex items-center gap-3 rounded-md px-2 py-2">
              <span className="min-w-0 flex-1 break-words font-semibold">{KNOWLEDGE_NAME}</span>
              <Switch
                label={KNOWLEDGE_NAME}
                checked={selection.knowledge.mode !== "none"}
                onChange={(on) => onChange({ ...selection, knowledge: { mode: on ? "all" : "none", doc_ids: [] } })}
              />
            </li>
            <li title={RECORDS_COMING_SOON} className="flex items-center gap-3 rounded-md px-2 py-2 text-muted-foreground">
              <span className="min-w-0 flex-1 break-words">
                {RECORDS_NAME} <span className="text-xs">(coming soon)</span>
              </span>
              <Lock className="size-4 shrink-0" aria-hidden="true" />
              <Switch label={RECORDS_COMING_SOON} checked={false} disabled />
            </li>
          </ul>
        </div>
      )}
    </div>
  );
}
