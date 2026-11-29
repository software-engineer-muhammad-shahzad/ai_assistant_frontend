"use client";

import { useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { ArchiveReminderBanner } from "./archive-reminder";
import { StorageBanner } from "./storage-banner";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { Brand } from "./brand";
import { SidebarBody } from "./sidebar";
import { ThemeToggle } from "./theme-toggle";
import { UserMenu } from "./user-menu";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { isAdmin, grant } = useAuth();
  const [navOpen, setNavOpen] = useState(false); // mobile drawer
  const [collapsed, setCollapsed] = useState(false); // desktop icon-only sidebar

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
      >
        Skip to content
      </a>

      <header className="flex h-16 shrink-0 items-center justify-between gap-2 border-b-2 border-gold bg-surface px-3 md:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setNavOpen(true)}
            aria-label="Open navigation menu"
          >
            <Menu />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="hidden md:inline-flex"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
          </Button>
          <Brand />
        </div>
        <div className="flex shrink-0 items-center gap-1 md:gap-2">
          <ThemeToggle />
          <UserMenu />
        </div>
      </header>

      {isAdmin && <ArchiveReminderBanner />}
      {isAdmin && <StorageBanner />}

      {!isAdmin && grant && (
        <div
          role="status"
          className="shrink-0 border-b border-border bg-info-bg px-4 py-1.5 text-center text-xs text-info"
        >
          Temporary knowledge base access until {formatDateTime(grant.valid_until)}
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <aside
          className={`sidebar-navy hidden shrink-0 border-r border-border transition-[width] duration-200 md:flex md:flex-col ${collapsed ? "w-16" : "w-72"}`}
        >
          <SidebarBody collapsed={collapsed} />
        </aside>

        {/* Mobile navigation drawer */}
        <DialogPrimitive.Root open={navOpen} onOpenChange={setNavOpen}>
          <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-black/50 md:hidden" />
            <DialogPrimitive.Content className="sidebar-navy fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-border shadow-xl md:hidden">
              <DialogPrimitive.Title className="sr-only">
                Navigation
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="sr-only">
                Pages and previous chats
              </DialogPrimitive.Description>
              <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b-2 border-gold px-3">
                <Brand />
                <DialogPrimitive.Close asChild>
                  <Button variant="ghost" size="icon" aria-label="Close menu">
                    <X />
                  </Button>
                </DialogPrimitive.Close>
              </div>
              <SidebarBody onNavigate={() => setNavOpen(false)} />
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>

        <main id="main" className="relative min-w-0 flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
}

export function PageContainer({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 md:px-8 md:py-8">
      {children}
    </div>
  );
}

/** Every page starts with this: the title, one line about the page, and the main action on the right. */
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
      <div className="min-w-0 flex-1 basis-64">
        <h1 dir="auto" className="break-words text-left text-2xl font-semibold tracking-tight">
          {title}
        </h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
