"use client";

import { useState } from "react";
import { ChevronDown, FileText } from "lucide-react";
import type { Source } from "@/lib/types";
import { cn } from "@/lib/utils";

interface DocumentSources {
  file: string;
  /** The passages of this document, in page order. */
  passages: Source[];
  /** "page 3", "pages 1, 2, 5", or "" when the document has no pages. */
  pages: string;
}

function groupByDocument(sources: Source[]): DocumentSources[] {
  const files = new Map<string, Source[]>();
  for (const s of sources) files.set(s.file, [...(files.get(s.file) ?? []), s]);
  return [...files].map(([file, list]) => {
    const passages = [...list].sort((a, b) => (a.page ?? 0) - (b.page ?? 0));
    const numbers = [...new Set(passages.map((p) => p.page).filter((p): p is number => p !== null))];
    const pages = numbers.length === 0 ? "" : `${numbers.length === 1 ? "page" : "pages"} ${numbers.join(", ")}`;
    return { file, passages, pages };
  });
}

/**
 * The sources of an answer, behind one "N sources" button: one line per document with its pages. Opening a document
 * shows the quoted passages. `actions` (copy, read aloud) sit on the same row as the button.
 */
export function Sources({
  sources,
  messageId,
  actions,
}: {
  sources: Source[];
  messageId: string;
  actions?: React.ReactNode;
}) {
  const [shown, setShown] = useState(false);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const documents = groupByDocument(sources);
  const listId = `${messageId}-sources`;

  function toggle(file: string) {
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(file)) next.delete(file);
      else next.add(file);
      return next;
    });
  }

  return (
    <section aria-label="Sources" className="mt-3">
      <div className="flex flex-wrap items-center gap-1">
        {documents.length > 0 && (
          <button
            type="button"
            onClick={() => setShown((s) => !s)}
            aria-expanded={shown}
            aria-controls={listId}
            className="mr-1 inline-flex items-center gap-2 rounded-full border border-control-border bg-surface px-3.5 py-1 text-sm font-medium hover:bg-surface-muted"
          >
            <FileText className="size-4 text-primary" aria-hidden="true" />
            {documents.length} source{documents.length === 1 ? "" : "s"}
            <ChevronDown className={cn("size-4 transition-transform", shown && "rotate-180")} aria-hidden="true" />
          </button>
        )}
        {actions}
      </div>

      {shown && (
        <ul id={listId} className="mt-2 divide-y divide-border rounded-lg border border-border bg-surface">
          {documents.map((d, index) => {
            const isOpen = open.has(d.file);
            const panelId = `${messageId}-source-${index}`;
            return (
              <li key={d.file}>
                <button
                  type="button"
                  onClick={() => toggle(d.file)}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-muted"
                >
                  <FileText className="size-4 shrink-0 text-primary" aria-hidden="true" />
                  <span className="min-w-0 flex-1 break-words">
                    <bdi className="font-medium">{d.file}</bdi>
                    {d.pages && <span className="text-muted-foreground"> · {d.pages}</span>}
                  </span>
                  <ChevronDown className={cn("size-4 shrink-0 transition-transform", isOpen && "rotate-180")} aria-hidden="true" />
                </button>
                {isOpen && (
                  <div id={panelId} className="space-y-2 px-3 pb-3">
                    {d.passages.map((p) => (
                      <figure key={p.id} className="rounded-md border-l-4 border-gold bg-surface-muted px-3 py-2">
                        {p.page !== null && (
                          <figcaption className="text-xs font-semibold text-muted-foreground">Page {p.page}</figcaption>
                        )}
                        <blockquote dir="auto" className="text-sm leading-relaxed">
                          {p.quote ? `“${p.quote}”` : "The original passage is no longer available (the document was changed or removed)."}
                        </blockquote>
                      </figure>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
