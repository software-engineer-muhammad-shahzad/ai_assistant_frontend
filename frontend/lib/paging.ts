/** The paging rules shared by every list. The server has the same page sizes (backend/core/http.py). */

export const PAGE_SIZES = [10, 20, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 20;

export const lastPage = (total: number, pageSize: number) => Math.max(1, Math.ceil(total / pageSize));

/**
 * The page numbers to show: the first, the last, the current one and its neighbours; `null` stands for a gap.
 * A "gap" of a single page shows that page instead, so the control keeps about the same width.
 */
export function pageNumbers(current: number, pages: number): (number | null)[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  // Near an end, show five numbers from that end.
  const start = current <= 4 ? 2 : current >= pages - 3 ? pages - 4 : current - 1;
  const end = current <= 4 ? 5 : current >= pages - 3 ? pages - 1 : current + 1;
  const middle = Array.from({ length: end - start + 1 }, (_, i) => start + i);
  return [1, ...(start > 2 ? [null] : []), ...middle, ...(end < pages - 1 ? [null] : []), pages];
}
