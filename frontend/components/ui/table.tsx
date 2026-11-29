"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Every table of the app: one header style, one row height, hover, and a header that stays at the top while a long
 * page scrolls. When the table is wider than its card it scrolls sideways inside the card (the page never does).
 * Put it in a <Card className="overflow-clip">.
 */
export function DataTable({
  caption,
  minWidth,
  busy,
  head,
  children,
}: {
  caption: string;
  /** In pixels: below this width the table scrolls sideways. */
  minWidth: number;
  /** The rows on screen are being replaced. */
  busy?: boolean;
  /** The <Th> cells. */
  head: React.ReactNode;
  children: React.ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  // A box that scrolls sideways would keep the header from sticking, so it only scrolls when it has to.
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const element = box.current;
    const table = element?.firstElementChild;
    if (!element || !table) return;
    const observer = new ResizeObserver(() => setWide(table.scrollWidth > element.clientWidth + 1));
    observer.observe(element);
    observer.observe(table);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={box} className={cn("transition-opacity", wide && "relative overflow-x-auto", busy && "opacity-60")} aria-busy={busy}>
      <table className="w-full text-sm" style={{ minWidth }}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="text-left">{head}</tr>
        </thead>
        <tbody className="[&>tr]:border-t [&>tr]:border-border [&>tr:first-child]:border-t-0 [&>tr:hover]:bg-surface-muted/60">
          {children}
        </tbody>
      </table>
    </div>
  );
}

type Align = { numeric?: boolean };

export function Th({ numeric, className, ...props }: React.ThHTMLAttributes<HTMLTableCellElement> & Align) {
  return (
    <th
      scope="col"
      className={cn(
        "sticky top-0 z-10 whitespace-nowrap border-b border-border bg-surface-muted px-3 py-2.5 font-semibold text-muted-foreground first:pl-4 last:pr-4",
        numeric && "text-right",
        className,
      )}
      {...props}
    />
  );
}

export function Td({ numeric, className, ...props }: React.TdHTMLAttributes<HTMLTableCellElement> & Align) {
  return (
    <td
      className={cn("h-14 px-3 py-2 align-middle first:pl-4 last:pr-4", numeric && "text-right tabular-nums", className)}
      {...props}
    />
  );
}

/** A long name on one line; the full text shows on hover. Urdu runs right to left. */
export function Truncate({ text, className }: { text: string; className?: string }) {
  return (
    <span dir="auto" title={text} className={cn("block max-w-[20rem] truncate text-left", className)}>
      {text}
    </span>
  );
}
