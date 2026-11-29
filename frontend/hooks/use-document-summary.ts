"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DocumentSummary } from "@/lib/types";

const POLL_MS = 3000;

/**
 * The numbers above a document list, and the files that are still being read. While any file waits or is being read,
 * everything refreshes every 3 seconds, and `onFinished` is told how each of those files ended, whatever page it is on.
 */
export function useDocumentSummary(
  load: (watch: string[]) => Promise<DocumentSummary>,
  refreshList: () => void,
  onFinished: (fileName: string, ok: boolean, error: string | null) => void,
) {
  const [summary, setSummary] = useState<DocumentSummary | null>(null);
  const watching = useRef(new Set<string>());
  const calls = useRef({ load, refreshList, onFinished });
  useEffect(() => {
    calls.current = { load, refreshList, onFinished };
  });

  const check = useCallback(async () => {
    try {
      const result = await calls.current.load([...watching.current]);
      const found = new Map(result.watched.map((w) => [w.file_name, w]));
      for (const name of [...watching.current]) {
        const file = found.get(name);
        if (file && (file.status === "READY" || file.status === "FAILED")) {
          watching.current.delete(name);
          calls.current.onFinished(name, file.status === "READY", file.error_message);
        } else if (!file && !result.active_names.includes(name)) {
          watching.current.delete(name); // deleted in the meantime
        }
      }
      result.active_names.forEach((name) => watching.current.add(name));
      setSummary(result);
    } catch {
      /* keep what is on screen; the next refresh will try again */
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(() => void check(), 0);
    return () => clearTimeout(first);
  }, [check]);

  const busy = (summary?.active ?? 0) > 0;
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => void check().then(() => calls.current.refreshList()), POLL_MS);
    return () => clearInterval(timer);
  }, [busy, check]);

  /** Files that were just uploaded or re-indexed. */
  const watch = useCallback(
    (names: string[]) => {
      names.forEach((name) => watching.current.add(name));
      return check();
    },
    [check],
  );
  /** A deleted file is not reported. */
  const forget = useCallback(
    (name: string) => {
      watching.current.delete(name);
      return check();
    },
    [check],
  );

  return { summary, watch, forget };
}
