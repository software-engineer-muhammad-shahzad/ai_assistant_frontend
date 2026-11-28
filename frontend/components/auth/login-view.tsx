"use client";

import { useState } from "react";
import { Loader2, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { ApiError } from "@/lib/api";

export function LoginView() {
  const { signIn } = useAuth();
  const [employeeNo, setEmployeeNo] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      // On success the app moves on by itself: to the page the person wanted,
      // or to the password change screen.
      await signIn(employeeNo, password);
    } catch (err) {
      setPassword("");
      if (err instanceof ApiError && err.status === 423) {
        // The message already says when the account unlocks.
        setError(err.message);
      } else if (err instanceof ApiError && err.status === 403) {
        setError(err.message); // disabled or expired account
      } else {
        setError(err instanceof Error ? err.message : "Login failed. Please try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center p-4">
      <div className="absolute right-3 top-3">
        <ThemeToggle />
      </div>

      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2.5">
          <div
            className="flex size-10 items-center justify-center rounded-md bg-primary text-primary-foreground"
            aria-hidden="true"
          >
            <ShieldCheck className="size-6" />
          </div>
          <span className="text-xl font-semibold tracking-tight">Safety Assistant</span>
        </div>

        <Card className="p-6">
          <h1 className="text-lg font-semibold">Log in</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Use your employee number and password.
          </p>

          <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
            <div>
              <label htmlFor="employee-no" className="mb-1.5 block text-sm font-medium">
                Employee number
              </label>
              <Input
                id="employee-no"
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                autoFocus
                required
                value={employeeNo}
                onChange={(e) => setEmployeeNo(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-medium">
                Password
              </label>
              <PasswordInput
                id="password"
                name="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {error && (
              <p role="alert" className="rounded-md border border-danger/30 bg-danger-bg px-3 py-2 text-sm text-danger">
                {error}
              </p>
            )}

            <Button type="submit" className="w-full" size="lg" disabled={busy || !employeeNo.trim() || !password}>
              {busy && <Loader2 className="animate-spin" />} {busy ? "Logging in…" : "Log in"}
            </Button>
          </form>
        </Card>

        <p className="mt-4 text-center text-xs text-muted-foreground">
          Activity in this system is recorded.
        </p>
      </div>
    </div>
  );
}
