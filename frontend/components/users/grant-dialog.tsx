"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { grantKnowledgeAccess } from "@/lib/auth-api";

/** Value for <input type="datetime-local"> (browser time zone). */
function localInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function GrantDialog({
  userId,
  userName,
  onClose,
  onGranted,
}: {
  userId: number;
  userName: string;
  onClose: () => void;
  onGranted: () => void;
}) {
  const [from, setFrom] = useState(() => localInput(new Date()));
  const [until, setUntil] = useState(() => localInput(new Date(Date.now() + 86_400_000)));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!from || !until) return setError("Choose a start and an end date.");
    setBusy(true);
    setError(null);
    try {
      // The browser time is sent as an exact moment (UTC), so there is no confusion.
      await grantKnowledgeAccess(userId, {
        valid_from: new Date(from).toISOString(),
        valid_until: new Date(until).toISOString(),
        reason: reason.trim() || null,
      });
      onGranted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not grant the permission.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent>
        <DialogTitle>Grant “Manage Knowledge Base”</DialogTitle>
        <DialogDescription>
          {userName} will be able to upload, replace, re-index and delete knowledge base documents
          until the end date. The access stops by itself.
        </DialogDescription>
        <form onSubmit={submit} className="mt-4 space-y-4" noValidate>
          <div>
            <label htmlFor="g-from" className="mb-1.5 block text-sm font-medium">Start</label>
            <Input id="g-from" type="datetime-local" required value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <label htmlFor="g-until" className="mb-1.5 block text-sm font-medium">End</label>
            <Input id="g-until" type="datetime-local" required value={until} onChange={(e) => setUntil(e.target.value)} />
          </div>
          <div>
            <label htmlFor="g-reason" className="mb-1.5 block text-sm font-medium">Reason</label>
            <Input id="g-reason" maxLength={500} placeholder="For example: update the handbook" value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          {error && (
            <p role="alert" className="rounded-md border border-danger/30 bg-danger-bg px-3 py-2 text-sm text-danger">{error}</p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button type="submit" disabled={busy}>
              {busy && <Loader2 className="animate-spin" />} Grant access
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
