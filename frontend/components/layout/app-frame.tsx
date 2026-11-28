"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, ShieldCheck } from "lucide-react";
import { loginUrlFor, useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { ErrorNotice } from "@/components/ui/empty-state";
import { requiredAccess } from "@/lib/access";
import { AppShell } from "./app-shell";
import { NoAccess } from "./no-access";

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-dvh items-center justify-center p-4">{children}</div>;
}

/**
 * Decides what to show: the login screen, the forced password change, or the
 * normal app with its sidebar. Not logged in -> /login (the wanted page is
 * remembered); must change password -> /change-password.
 */
export function AppFrame({ children }: { children: React.ReactNode }) {
  const { status, error, isAdmin, canManageKnowledge, reload } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const isLogin = pathname === "/login";
  const isChange = pathname === "/change-password";

  useEffect(() => {
    if (status === "anon" && !isLogin) router.replace(loginUrlFor(pathname));
    if (status === "must-change" && !isChange) router.replace("/change-password");
    if (status === "authed" && isLogin) {
      const next = new URLSearchParams(window.location.search).get("next");
      router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
    }
  }, [status, isLogin, isChange, pathname, router]);

  // The login screen itself (nobody is logged in).
  if (isLogin && (status === "anon" || status === "error")) return <>{children}</>;

  if (status === "loading" || (status === "anon" && !isLogin) || (isLogin && status !== "must-change")) {
    return (
      <Centered>
        <div className="flex items-center gap-3 text-muted-foreground" role="status">
          <Loader2 className="size-5 animate-spin" aria-hidden="true" />
          Loading…
        </div>
      </Centered>
    );
  }

  if (status === "error") {
    return (
      <Centered>
        <div className="w-full max-w-md space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <ShieldCheck className="size-5" aria-hidden="true" />
            </div>
            <span className="text-base font-semibold">Safety Assistant</span>
          </div>
          <ErrorNotice
            title="Cannot reach the server"
            message={error ?? "Check that the API server is running."}
            action={
              <Button variant="secondary" size="sm" onClick={() => void reload()}>
                Try again
              </Button>
            }
          />
        </div>
      </Centered>
    );
  }

  if (status === "must-change") {
    // Only the password change page is allowed in this state.
    if (!isChange) return null;
    return <Centered>{children}</Centered>;
  }

  const access = requiredAccess(pathname);
  const allowed = access === null || (access === "admin" ? isAdmin : canManageKnowledge);
  return <AppShell>{allowed ? children : <NoAccess />}</AppShell>;
}
