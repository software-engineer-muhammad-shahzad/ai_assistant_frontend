"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Loads data with a loader that depends on filters. Runs again whenever `key`
 * changes (put every filter into the key) or `reload()` is called. The data
 * that is already on screen stays until the new data arrives.
 */
export function useLoad<T>(loader: () => Promise<T>, key: string) {
  const [state, setState] = useState<{
    done: string | null;
    data: T | null;
    error: string | null;
  }>({ done: null, data: null, error: null });
  const [attempt, setAttempt] = useState(0);
  const loaderRef = useRef(loader);
  useEffect(() => {
    loaderRef.current = loader;
  });

  const wanted = `${key}#${attempt}`;
  useEffect(() => {
    let cancelled = false;
    loaderRef.current()
      .then((data) => {
        if (!cancelled) setState({ done: wanted, data, error: null });
      })
      .catch((e: unknown) => {
        if (!cancelled)
          setState((s) => ({
            done: wanted,
            data: s.data,
            error: e instanceof Error ? e.message : "Something went wrong",
          }));
      });
    return () => {
      cancelled = true;
    };
  }, [wanted]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  // `switching`: what is on screen answers other filters or another page than the ones asked for now.
  // (A reload of the same key is quiet: `switching` stays false.)
  const switching = state.done !== null && !state.done.startsWith(`${key}#`);
  return { data: state.data, error: state.error, loading: state.done !== wanted, switching, reload };
}
