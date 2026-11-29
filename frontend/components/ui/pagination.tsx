import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { formatNumber } from "@/lib/format";
import { PAGE_SIZES, lastPage, pageNumbers } from "@/lib/paging";
import { cn } from "@/lib/utils";

/**
 * The page control under every paged list: "Showing 21–40 of 312", the page size, and Previous / page numbers / Next.
 */
export function Pagination({
  page,
  pageSize,
  total,
  onPage,
  onPageSize,
  loading = false,
  label = "Pages",
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
  /** The page that was asked for has not arrived yet. */
  loading?: boolean;
  /** The name of this control, when a screen has more than one. */
  label?: string;
}) {
  const pages = lastPage(total, pageSize);
  const current = Math.min(page, pages);
  const from = total === 0 ? 0 : (current - 1) * pageSize + 1;
  const to = Math.min(total, current * pageSize);
  return (
    <nav
      aria-label={label}
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border px-4 py-2.5 text-sm text-muted-foreground"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="flex items-center gap-2 text-xs tabular-nums" aria-live="polite">
          Showing {formatNumber(from)}–{formatNumber(to)} of {formatNumber(total)}
          {/* The place of the spinner is always kept, so nothing moves. */}
          <Loader2 className={cn("size-4", loading ? "animate-spin" : "invisible")} aria-hidden="true" />
        </p>
        <label className="flex items-center gap-2 text-xs">
          Per page
          <Select value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))} className="h-8 px-2">
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>{size}</option>
            ))}
          </Select>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        <Button variant="secondary" size="sm" disabled={current <= 1} onClick={() => onPage(current - 1)}>
          <ChevronLeft /> Previous
        </Button>
        <ul className="flex flex-wrap items-center gap-1">
          {pageNumbers(current, pages).map((n, index) =>
            n === null ? (
              <li key={`gap-${index}`} className="px-1.5" aria-hidden="true">…</li>
            ) : (
              <li key={n}>
                <button
                  type="button"
                  onClick={() => onPage(n)}
                  aria-label={`Page ${n}`}
                  aria-current={n === current ? "page" : undefined}
                  className={cn(
                    "h-8 min-w-8 rounded-md px-2 text-sm tabular-nums transition-colors",
                    n === current
                      ? "bg-primary font-semibold text-primary-foreground"
                      : "text-foreground hover:bg-surface-muted",
                  )}
                >
                  {formatNumber(n)}
                </button>
              </li>
            ),
          )}
        </ul>
        <Button variant="secondary" size="sm" disabled={current >= pages} onClick={() => onPage(current + 1)}>
          Next <ChevronRight />
        </Button>
      </div>
    </nav>
  );
}
