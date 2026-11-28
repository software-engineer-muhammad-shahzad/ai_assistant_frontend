"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Circle, KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { PageContainer, PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PasswordInput } from "@/components/ui/password-input";
import { changePassword } from "@/lib/auth-api";
import { cn } from "@/lib/utils";

function Rule({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  const Icon = ok ? CheckCircle2 : Circle;
  return (
    <li className={cn("flex items-center gap-2", ok ? "text-success" : "text-muted-foreground")}>
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
      <span className="sr-only">{ok ? "(done)" : "(not yet)"}</span>
    </li>
  );
}

export function ChangePasswordView() {
  const { status, endSession } = useAuth();
  const router = useRouter();
  const forced = status === "must-change";
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  // Same rules as the backend.
  const longEnough = next.length >= 10;
  const hasLetter = /\p{L}/u.test(next);
  const hasNumber = /\d/.test(next);
  const different = next.length > 0 && next !== current;
  const matches = next.length > 0 && next === confirm;
  const valid = longEnough && hasLetter && hasNumber && different && matches && current.length > 0;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      await changePassword(current, next);
      // The backend has already ended the session (cookie cleared).
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change the password.");
    } finally {
      setBusy(false);
    }
  }

  function goToLogin() {
    endSession();
    router.replace("/login");
  }
  // Leave by itself after a few seconds; the button does the same at once.
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(goToLogin, 5000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  if (done) {
    return (
      <Card className="w-full max-w-md p-6 text-center">
        <CheckCircle2 className="mx-auto size-10 text-success" aria-hidden="true" />
        <h1 className="mt-3 text-lg font-semibold">Password changed</h1>
        <p className="mt-1 text-sm text-muted-foreground" role="status">
          Password changed. Please log in with your new password.
        </p>
        <Button className="mt-5" onClick={goToLogin}>
          Go to login
        </Button>
      </Card>
    );
  }

  const form = (
    <Card className="w-full max-w-md p-6">
      {forced && (
        <>
          <div className="mb-4 flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground" aria-hidden="true">
              <ShieldCheck className="size-5" />
            </div>
            <span className="text-base font-semibold">Safety Assistant</span>
          </div>
          <h1 className="text-lg font-semibold">You must set a new password before continuing</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Enter the temporary password you were given, then choose your own.
          </p>
        </>
      )}

      <form onSubmit={submit} className={cn("space-y-4", forced && "mt-5")} noValidate>
        <div>
          <label htmlFor="current" className="mb-1.5 block text-sm font-medium">
            {forced ? "Temporary password" : "Current password"}
          </label>
          <PasswordInput id="current" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
        </div>
        <div>
          <label htmlFor="new" className="mb-1.5 block text-sm font-medium">New password</label>
          <PasswordInput id="new" autoComplete="new-password" required value={next} onChange={(e) => setNext(e.target.value)} />
        </div>
        <div>
          <label htmlFor="confirm" className="mb-1.5 block text-sm font-medium">Confirm new password</label>
          <PasswordInput id="confirm" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </div>

        <ul className="space-y-1 text-sm" aria-label="Password rules">
          <Rule ok={longEnough}>At least 10 characters</Rule>
          <Rule ok={hasLetter && hasNumber}>Letters and numbers</Rule>
          <Rule ok={different}>Different from the current password</Rule>
          <Rule ok={matches}>Both new passwords are the same</Rule>
        </ul>

        {error && (
          <p role="alert" className="rounded-md border border-danger/30 bg-danger-bg px-3 py-2 text-sm text-danger">
            {error}
          </p>
        )}

        <Button type="submit" className="w-full" disabled={!valid || busy}>
          {busy && <Loader2 className="animate-spin" />} Change password
        </Button>
        {!forced && (
          <p className="text-center text-xs text-muted-foreground">
            You will be logged out and must log in again with the new password.
          </p>
        )}
      </form>
    </Card>
  );

  if (forced) return form;
  return (
    <PageContainer>
      <PageHeader title="Change password" description="Choose a new password for your account." actions={<KeyRound className="size-5 text-muted-foreground" aria-hidden="true" />} />
      {form}
    </PageContainer>
  );
}
