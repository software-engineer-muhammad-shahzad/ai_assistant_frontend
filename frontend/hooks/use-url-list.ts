"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { DEFAULT_PAGE_SIZE, PAGE_SIZES, lastPage } from "@/lib/paging";

type How = "push" | "replace";

/**
 * The page, page size, search and filters of a list, kept in the address (?page=3&status=failed), so that reload and
 * the Back button keep the position. `prefix` separates two lists on the same screen.
 *
 * Changing anything except the page goes back to page 1. "push" adds a step to the Back button, "replace" does not.
 */
export function useUrlList(prefix = "") {
  const params = useSearchParams();
  const get = (name: string) => params.get(prefix + name) ?? "";

  const askedPage = Number(get("page"));
  const page = Number.isInteger(askedPage) && askedPage >= 1 ? askedPage : 1;
  const askedSize = Number(get("size"));
  const pageSize = (PAGE_SIZES as readonly number[]).includes(askedSize) ? askedSize : DEFAULT_PAGE_SIZE;

  const set = useCallback(
    (changes: Record<string, string | number>, how: How = "push") => {
      const next = new URLSearchParams(window.location.search);
      if (!("page" in changes)) next.delete(`${prefix}page`);
      for (const [name, value] of Object.entries(changes)) {
        const usual = value === "" || (name === "page" && value === 1) || (name === "size" && value === DEFAULT_PAGE_SIZE);
        if (usual) next.delete(prefix + name);
        else next.set(prefix + name, String(value));
      }
      const query = next.toString();
      const address = window.location.pathname + (query ? `?${query}` : "");
      if (address === window.location.pathname + window.location.search) return;
      // Next.js keeps useSearchParams in step with the browser's own history functions.
      if (how === "push") window.history.pushState(null, "", address);
      else window.history.replaceState(null, "", address);
    },
    [prefix],
  );

  return {
    get,
    page,
    pageSize,
    set,
    setPage: useCallback((n: number, how: How = "push") => set({ page: n }, how), [set]),
    setPageSize: useCallback((size: number) => set({ size }), [set]),
  };
}

/** The value of a filter from the address, if it is one of the allowed ones ("" = no filter). */
export function oneOf<T extends string>(value: string, allowed: readonly T[]): T | "" {
  return (allowed as readonly string[]).includes(value) ? (value as T) : "";
}

/**
 * When the page on screen no longer exists (its last item was deleted, or the address asks for page 99), move to the
 * last page that does.
 */
export function useKeepPageInRange(
  list: { data: { total: number; page: number; page_size: number } | null; loading: boolean },
  page: number,
  pageSize: number,
  setPage: (n: number, how: How) => void,
) {
  const { data, loading } = list;
  useEffect(() => {
    if (loading || !data || data.page !== page || data.page_size !== pageSize) return;
    const last = lastPage(data.total, pageSize);
    if (page > last) setPage(last, "replace");
  }, [data, loading, page, pageSize, setPage]);
}

/**
 * The text of a search box whose value lives in the address: typing updates the address a moment after the person
 * stops; Back, reload and "Clear filters" update the box.
 */
export function useSearchBox(inAddress: string, commit: (text: string) => void, ms = 350) {
  const [text, setText] = useState(inAddress);
  const [seen, setSeen] = useState(inAddress);
  if (inAddress !== seen) {
    setSeen(inAddress);
    if (inAddress !== text.trim()) setText(inAddress);
  }
  const commitRef = useRef(commit);
  useEffect(() => {
    commitRef.current = commit;
  });
  useEffect(() => {
    if (text.trim() === inAddress) return;
    const timer = setTimeout(() => commitRef.current(text.trim()), ms);
    return () => clearTimeout(timer);
  }, [text, inAddress, ms]);
  return [text, setText] as const;
}
