"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Archive,
  BookOpen,
  Building2,
  FolderUp,
  History,
  MessageSquare,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { cn } from "@/lib/utils";

type Item = { href: string; label: string; icon: LucideIcon; need?: "admin" | "knowledge" };

const ALL_ITEMS: Item[] = [
  { href: "/", label: "Chat", icon: MessageSquare },
  { href: "/uploads", label: "My Uploads", icon: FolderUp },
  { href: "/knowledge", label: "Knowledge Base", icon: BookOpen, need: "knowledge" },
  { href: "/users", label: "Users", icon: Users, need: "admin" },
  { href: "/activity", label: "Activity", icon: History, need: "admin" },
  { href: "/departments", label: "Departments", icon: Building2, need: "admin" },
  { href: "/archives", label: "Archives", icon: Archive, need: "admin" },
  { href: "/status", label: "Status", icon: Activity, need: "admin" },
];

export function NavLinks({
  onNavigate,
  collapsed = false,
}: {
  onNavigate?: () => void;
  collapsed?: boolean;
}) {
  const pathname = usePathname();
  const { isAdmin, canManageKnowledge } = useAuth();
  // Only show what this person is allowed to open.
  const NAV_ITEMS = ALL_ITEMS.filter(
    (i) => !i.need || (i.need === "admin" ? isAdmin : canManageKnowledge),
  );
  return (
    <nav aria-label="Main" className={cn("flex shrink-0 flex-col gap-0.5", collapsed ? "items-center p-2" : "p-3")}>
      {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            aria-label={collapsed ? label : undefined}
            title={collapsed ? label : undefined}
            className={cn(
              "flex items-center rounded-md text-sm font-medium transition-colors",
              collapsed ? "size-10 justify-center" : "gap-3 px-3 py-1.5",
              active
                ? "bg-accent text-accent-foreground shadow-[inset_3px_0_0_var(--gold)]"
                : "text-muted-foreground hover:bg-surface-muted hover:text-foreground",
            )}
          >
            <Icon className="size-[1.125rem]" aria-hidden="true" />
            {!collapsed && label}
          </Link>
        );
      })}
    </nav>
  );
}
