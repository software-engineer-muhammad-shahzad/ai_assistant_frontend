"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, KeyRound, LogOut } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { RoleBadge } from "@/components/users/badges";
import { TEXT_SIZES, setTextSize, useTextSize } from "@/lib/text-size";
import { cn } from "@/lib/utils";

/** Top-right menu: who is logged in, change password, log out. */
export function UserMenu() {
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const textSize = useTextSize();

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!user) return null;
  const initials = `${user.first_name[0] ?? ""}${user.last_name[0] ?? ""}`.toUpperCase();

  return (
    <div className="relative" ref={box}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${user.full_name}`}
        className="flex h-9 items-center gap-2 rounded-md px-2 text-sm hover:bg-surface-muted"
      >
        <span className="flex size-7 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">
          {initials}
        </span>
        <span className="hidden max-w-40 truncate font-medium sm:inline">{user.full_name}</span>
        <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-30 mt-1 w-80 max-w-[calc(100vw-1rem)] rounded-lg border border-border bg-surface p-1 shadow-lg"
        >
          <div className="border-b border-border px-3 py-2.5">
            <p className="font-medium">{user.full_name}</p>
            <p className="text-xs text-muted-foreground">Employee no. {user.employee_no}</p>
            <RoleBadge role={user.role} className="mt-2" />
          </div>
          <div role="group" aria-label="Text size" className="border-b border-border px-3 py-2.5">
            <p className="text-xs text-muted-foreground" aria-hidden="true">Text size</p>
            <div className="mt-1.5 grid grid-cols-3 gap-1">
              {TEXT_SIZES.map(({ value, label, percent }) => (
                <button
                  key={value}
                  type="button"
                  role="menuitemradio"
                  aria-checked={textSize === value}
                  title={`${percent}%`}
                  onClick={() => setTextSize(value)}
                  className={cn(
                    "rounded-md border px-1 py-1 text-sm",
                    textSize === value
                      ? "border-primary bg-primary font-semibold text-primary-foreground"
                      : "border-control-border hover:bg-surface-muted",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <Link
            href="/change-password"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="mt-1 flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-surface-muted"
          >
            <KeyRound className="size-4" aria-hidden="true" /> Change password
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              void signOut();
            }}
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-surface-muted"
          >
            <LogOut className="size-4" aria-hidden="true" /> Log out
          </button>
        </div>
      )}
    </div>
  );
}
