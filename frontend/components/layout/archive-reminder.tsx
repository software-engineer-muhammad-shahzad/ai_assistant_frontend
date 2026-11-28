"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AlertTriangle, Archive, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { archiveMonth, getArchiveReminders, type ArchiveReminder } from "@/lib/archives-api";
import { cn } from "@/lib/utils";

const RECHECK_MS = 10 * 60_000;
const SNOOZE_KEY = "archive-remind-later"; // the local date (YYYY-MM-DD) until which the pop-up stays away

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function snoozedToday(): boolean {
  try {
    return localStorage.getItem(SNOOZE_KEY) === today(); // "Remind me later": back again tomorrow
  } catch {
    return false;
  }
}

/**
 * For administrators: "<Month Year> history is ready to archive". Archive now starts the archive (it only writes
 * the file and verifies it, nothing is deleted). After 7 days without action the warning is stronger.
 */
export function ArchiveReminderBanner() {
  const pathname = usePathname();
  const [items, setItems] = useState<ArchiveReminder[]>([]);
  const [snoozed, setSnoozed] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      getArchiveReminders()
        .then((r) => setItems(r.items))
        .catch(() => undefined), // a failed check must never disturb the page
    [],
  );

  useEffect(() => {
    // The check happens in a callback (after the answer arrives), not while rendering.
    const first = setTimeout(() => {
      setSnoozed(snoozedToday());
      void load();
    }, 0);
    const timer = setInterval(load, RECHECK_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [load]);

  if (items.length === 0 || snoozed || pathname.startsWith("/archives")) return null;

  // The oldest waiting month first (all its types: chats and activity).
  const month = items[0].month;
  const group = items.filter((i) => i.month === month);
  const strong = group.some((i) => i.strong);
  const waited = Math.max(...group.map((i) => i.days_waiting));
  const more = new Set(items.map((i) => i.month)).size - 1;

  async function archiveNow() {
    setWorking(true);
    setError(null);
    try {
      for (const item of group) await archiveMonth(item.type, item.month);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The archive failed.");
    } finally {
      setWorking(false);
    }
  }

  function remindLater() {
    try {
      localStorage.setItem(SNOOZE_KEY, today());
    } catch {
      /* the reminder just comes back on the next page load */
    }
    setSnoozed(true);
  }

  return (
    <div
      role="alert"
      className={cn(
        "flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1.5 border-b px-4 py-2 text-center text-xs",
        strong ? "border-danger/40 bg-danger-bg text-danger" : "border-border bg-warning-bg text-warning",
      )}
    >
      <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
      <span className={cn(strong && "font-semibold")}>
        {group[0].label} history is ready to archive
        {more > 0 ? ` (and ${more} more month${more === 1 ? "" : "s"})` : ""}.
        {strong
          ? ` It has been waiting ${waited} days: archive it soon so the database does not fill up.`
          : ""}
      </span>
      <span className="flex items-center gap-2">
        <Button size="sm" onClick={archiveNow} disabled={working}>
          {working ? <Loader2 className="animate-spin" /> : <Archive />} Archive now
        </Button>
        <Button size="sm" variant="secondary" onClick={remindLater} disabled={working}>
          Remind me later
        </Button>
        <Link href="/archives" className="font-medium underline underline-offset-2">
          Open Archives
        </Link>
      </span>
      {error && <span className="basis-full font-medium">{error}</span>}
    </div>
  );
}
