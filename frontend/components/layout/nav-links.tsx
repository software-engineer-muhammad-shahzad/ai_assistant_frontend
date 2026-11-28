"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Archive,
  BookOpen,
  Building2,
  ChevronDown,
  FolderUp,
  History,
  MessageSquare,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { cn } from "@/lib/utils";
import { OrganizationDataNav, SourcesNav } from "./sources-nav";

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
  const [sourcesOpen, setSourcesOpen] = useState(true); // the list under "My Uploads"
  const { isAdmin, canManageKnowledge } = useAuth();
  // Only show what this person is allowed to open.
  const NAV_ITEMS = ALL_ITEMS.filter(
    (i) => !i.need || (i.need === "admin" ? isAdmin : canManageKnowledge),
  );
  return (
    <nav aria-label="Main" className={cn("flex flex-col gap-1", collapsed ? "items-center p-2" : "p-3")}>
      {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        // "My Uploads" opens a list: the sources the open chat searches (not in the narrow icon-only sidebar)
        if (href === "/uploads" && !collapsed) {
          return (
            <div key={href}>
              <div
                className={cn(
                  "flex items-center rounded-md text-sm font-medium transition-colors",
                  active ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-surface-muted hover:text-foreground",
                )}
              >
                <Link
                  href={href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2"
                >
                  <Icon className="size-4" aria-hidden="true" />
                  {label}
                </Link>
                <button
                  type="button"
                  onClick={() => setSourcesOpen((o) => !o)}
                  aria-expanded={sourcesOpen}
                  aria-controls="sources-nav"
                  aria-label={sourcesOpen ? "Hide the sources list" : "Show the sources list"}
                  className="mr-1 rounded p-1.5 hover:bg-surface"
                >
                  <ChevronDown className={cn("size-4 transition-transform", !sourcesOpen && "-rotate-90")} aria-hidden="true" />
                </button>
              </div>
              {sourcesOpen && (
                <div id="sources-nav" className="mt-1 mb-1">
                  <SourcesNav />
                </div>
              )}
              <OrganizationDataNav />
            </div>
          );
        }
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
              collapsed ? "size-10 justify-center" : "gap-3 px-3 py-2",
              active
                ? "bg-accent text-accent-foreground"
                : "text-muted-foreground hover:bg-surface-muted hover:text-foreground",
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            {!collapsed && label}
          </Link>
        );
      })}
    </nav>
  );
}
