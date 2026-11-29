"use client";

import { useId, useState } from "react";
import { Info } from "lucide-react";

/** A small "i" button: its text appears on hover, keyboard focus or tap, and Escape hides it. */
export function InfoTip({ label, text }: { label: string; text: string }) {
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const id = useId();
  const open = hover || pinned;
  return (
    <span className="relative inline-flex shrink-0" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <button
        type="button"
        aria-label={label}
        aria-describedby={id}
        aria-expanded={open}
        onClick={() => setPinned((p) => !p)}
        onFocus={() => setHover(true)}
        onBlur={() => {
          setHover(false);
          setPinned(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setHover(false);
            setPinned(false);
          }
        }}
        className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-surface-muted hover:text-foreground"
      >
        <Info className="size-4" aria-hidden="true" />
      </button>
      <span
        id={id}
        role="tooltip"
        dir="auto"
        className={
          open
            ? "absolute right-0 top-full z-20 w-max max-w-[min(20rem,70vw)] break-words rounded-md border border-control-border bg-surface px-3 py-2 text-left text-xs text-foreground shadow-lg"
            : "sr-only"
        }
      >
        {text}
      </span>
    </span>
  );
}
