"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface RowAction {
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
  /** Said under a disabled action: why it cannot be used. */
  reason?: string;
}

/**
 * The "..." button of a table row and its menu. Keyboard: Enter opens, arrows move, Escape closes.
 * The menu is drawn on top of the page, so a table that scrolls does not cut it off.
 */
export function RowMenu({ label, actions }: { label: string; actions: RowAction[] }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();

  const items = () => Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);

  function close(focusTrigger = true) {
    setOpen(false);
    if (focusTrigger) trigger.current?.focus();
  }

  // Place the menu by its button (above it when there is no room below) and focus the first action.
  useLayoutEffect(() => {
    const element = menu.current;
    const button = trigger.current;
    if (!open || !element || !button) return;
    const at = button.getBoundingClientRect();
    const below = at.bottom + 4;
    const top = below + element.offsetHeight > window.innerHeight - 8 ? at.top - element.offsetHeight - 4 : below;
    element.style.top = `${Math.max(8, top)}px`;
    element.style.left = `${Math.max(8, at.right - element.offsetWidth)}px`;
    element.style.visibility = "visible";
    items()[0]?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!menu.current?.contains(target) && !trigger.current?.contains(target)) setOpen(false);
    };
    const moved = () => setOpen(false);
    document.addEventListener("mousedown", outside);
    window.addEventListener("resize", moved);
    window.addEventListener("scroll", moved, true);
    return () => {
      document.removeEventListener("mousedown", outside);
      window.removeEventListener("resize", moved);
      window.removeEventListener("scroll", moved, true);
      setOpen(false); // the page was left while the menu was open
    };
  }, [open]);

  function onKeyDown(e: React.KeyboardEvent) {
    const list = items();
    const index = list.indexOf(document.activeElement as HTMLButtonElement);
    const go = (n: number) => {
      e.preventDefault();
      list[(n + list.length) % list.length]?.focus();
    };
    if (e.key === "ArrowDown") go(index + 1);
    else if (e.key === "ArrowUp") go(index - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(list.length - 1);
    else if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "Tab") close();
  }

  return (
    <>
      <Button
        ref={trigger}
        variant="ghost"
        size="icon"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        title="Actions"
        onClick={() => setOpen((o) => !o)}
      >
        <MoreHorizontal />
      </Button>
      {open &&
        createPortal(
          <div
            ref={menu}
            id={id}
            role="menu"
            aria-label={label}
            onKeyDown={onKeyDown}
            className="invisible fixed z-40 w-60 rounded-lg border border-control-border bg-surface p-1 text-sm shadow-xl"
          >
            {actions.map(({ label: name, icon: Icon, onSelect, danger, disabled, reason }) => (
              <button
                key={name}
                type="button"
                role="menuitem"
                tabIndex={-1}
                aria-disabled={disabled || undefined}
                onClick={() => {
                  if (disabled) return;
                  close(); // the focus is back on the row's button before a dialog opens
                  onSelect();
                }}
                className={cn(
                  "flex w-full items-start gap-2.5 rounded-md px-3 py-2 text-left hover:bg-surface-muted focus-visible:bg-surface-muted",
                  danger && !disabled && "text-danger",
                  disabled && "cursor-not-allowed text-muted-foreground",
                )}
              >
                <Icon className="mt-1 size-4 shrink-0" aria-hidden="true" />
                <span>
                  {name}
                  {disabled && reason && <span className="block text-xs">{reason}</span>}
                </span>
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
