"use client";

import { useState } from "react";
import { Check, Copy, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DialogActions } from "@/components/ui/field";
import { copyText } from "@/lib/clipboard";

/** Shows a temporary password ONCE (it cannot be shown again). */
export function TempPasswordDialog({
  open,
  title,
  who,
  password,
  onClose,
}: {
  open: boolean;
  title: string;
  who: string;
  password: string;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          Temporary password for {who}. Give it to the user in person or by phone.
        </DialogDescription>
        <div className="mt-4 flex items-center gap-2">
          <code
            className="min-w-0 flex-1 select-all break-all rounded-md border border-border bg-surface-muted px-3 py-2 text-base font-semibold tracking-wide"
            aria-label="Temporary password"
          >
            {password}
          </code>
          <Button
            variant="secondary"
            onClick={async () => {
              setCopied(await copyText(password));
              setTimeout(() => setCopied(false), 2000);
            }}
          >
            {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
          </Button>
        </div>
        <p className="mt-3 flex items-start gap-2 rounded-md bg-warning-bg p-3 text-sm text-warning">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          This password is shown only once. The user must choose a new password at the first login.
        </p>
        <DialogActions className="mt-5">
          <Button onClick={onClose}>Done</Button>
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}
