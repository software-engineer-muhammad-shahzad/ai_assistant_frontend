"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DialogActions, Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { grantKnowledgeAccess } from "@/lib/auth-api";
import { dateTimeInputValue, fromDateTimeInput } from "@/lib/format";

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
  const [from, setFrom] = useState(() => dateTimeInputValue(new Date()));
  const [until, setUntil] = useState(() => dateTimeInputValue(new Date(Date.now() + 86_400_000)));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fromProblem = from ? null : "Choose when the access starts.";
  const untilProblem = !until ? "Choose when the access ends." : from && until <= from ? "The end must be after the start." : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (fromProblem || untilProblem) return;
    setBusy(true);
    setError(null);
    try {
      // The fields hold Pakistan time; the exact moment (UTC) is sent, so there is no confusion.
      await grantKnowledgeAccess(userId, {
        valid_from: fromDateTimeInput(from),
        valid_until: fromDateTimeInput(until),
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
          <Field label="Start" htmlFor="g-from" hint="Pakistan time." error={fromProblem}>
            <Input id="g-from" type="datetime-local" required value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label="End" htmlFor="g-until" hint="Pakistan time." error={untilProblem}>
            <Input id="g-until" type="datetime-local" required value={until} onChange={(e) => setUntil(e.target.value)} />
          </Field>
          <Field label="Reason (optional)" htmlFor="g-reason">
            <Input id="g-reason" dir="auto" maxLength={500} placeholder="For example: update the handbook" value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <FormError message={error} />
          <DialogActions>
            <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button type="submit" disabled={busy}>
              {busy && <Loader2 className="animate-spin" />} Grant access
            </Button>
          </DialogActions>
        </form>
      </DialogContent>
    </Dialog>
  );
}
