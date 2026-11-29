/**
 * One way to write dates, times, sizes and counts in the whole app. Dates and times are shown in Pakistan time,
 * wherever the computer is set to.
 */

const ZONE = "Asia/Karachi";
const OFFSET = "+05:00"; // Pakistan has no summer time
const OFFSET_MS = 5 * 3_600_000;
const DAY_MS = 86_400_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A date from the API. The API's times are UTC; some of them come without the "Z", which is added here. */
export function parseDate(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return new Date(`${value}T00:00:00${OFFSET}`); // a calendar day
  const zoned = /(Z|[+-]\d{2}:?\d{2})$/i.test(value);
  return new Date(zoned ? value : `${value.replace(" ", "T")}Z`);
}

const partsFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: ZONE,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function parts(date: Date) {
  const found = Object.fromEntries(partsFormat.formatToParts(date).map((p) => [p.type, p.value]));
  return {
    year: found.year,
    month: Number(found.month),
    day: Number(found.day),
    hour: found.hour,
    minute: found.minute,
  };
}

const valid = (iso: string | null | undefined): Date | null => {
  if (!iso) return null;
  const date = parseDate(iso);
  return Number.isNaN(date.getTime()) ? null : date;
};

/** "29 Nov 2026" */
export function formatDate(iso: string | null | undefined): string {
  const date = valid(iso);
  if (!date) return "—";
  const p = parts(date);
  return `${p.day} ${MONTHS[p.month - 1]} ${p.year}`;
}

/** "29 Nov 2026, 14:35" */
export function formatDateTime(iso: string | null | undefined): string {
  const date = valid(iso);
  if (!date) return "—";
  const p = parts(date);
  return `${p.day} ${MONTHS[p.month - 1]} ${p.year}, ${p.hour}:${p.minute}`;
}

/** "Just now", "5 min ago", "3 h ago", "2 d ago"; null when it was a week ago or more (or is in the future). */
export function formatRelative(iso: string | null | undefined, now = Date.now()): string | null {
  const date = valid(iso);
  if (!date) return null;
  const minutes = Math.floor((now - date.getTime()) / 60_000);
  if (minutes < -1 || minutes >= 7 * 24 * 60) return null;
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours} h ago` : `${Math.floor(hours / 24)} d ago`;
}

/** 1234567 -> "1,234,567" */
export const formatNumber = (value: number) => value.toLocaleString("en-GB");

/** "512 B", "14 KB", "3.2 MB", "1.5 GB" */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
}

export const formatMegabytes = (mb: number) => formatBytes(Math.round(mb * 1024 ** 2));

/* ------------------------------------------------ date fields (they hold Pakistan time) */

const pad = (n: number) => String(n).padStart(2, "0");

/** The value of <input type="date"> for a moment ("" for none). */
export function dateInputValue(iso: string | null): string {
  const date = valid(iso);
  if (!date) return "";
  const p = parts(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** The value of <input type="datetime-local"> for a moment. */
export function dateTimeInputValue(date: Date): string {
  const p = parts(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${p.hour}:${p.minute}`;
}

/** The exact moment (UTC text) for what a <input type="datetime-local"> holds. */
export const fromDateTimeInput = (value: string) => new Date(`${value}:00${OFFSET}`).toISOString();

/** The last second of the chosen day, as an exact moment. */
export const endOfDayIso = (date: string) => new Date(`${date}T23:59:59${OFFSET}`).toISOString();

/**
 * The days chosen in a "From" / "To" filter, as the exact moments the server compares with: from the start of the
 * first day up to (not including) the start of the day after the last one, in Pakistan time.
 */
export function dayRange(from: string, to: string): { date_from?: string; date_to?: string } {
  const moment = (day: string, daysLater: number) => {
    if (!day) return undefined;
    const time = parseDate(day).getTime() + daysLater * DAY_MS;
    return Number.isNaN(time) ? day : new Date(time).toISOString(); // a nonsense date: the server says so
  };
  return { date_from: moment(from, 0), date_to: moment(to, 1) };
}

/* ------------------------------------------------ grouping */

const AGE_GROUPS = ["Today", "Yesterday", "Last 7 days", "Older"] as const;

const dayNumber = (time: number) => Math.floor((time + OFFSET_MS) / DAY_MS);

/** Items grouped by the calendar day of their date; empty groups are left out, the order inside is kept. */
export function groupByAge<T>(items: T[], date: (item: T) => string, now = new Date()) {
  const today = dayNumber(now.getTime());
  const groups = AGE_GROUPS.map((label) => ({ label, items: [] as T[] }));
  for (const item of items) {
    const age = today - dayNumber(parseDate(date(item)).getTime());
    groups[age <= 0 ? 0 : age === 1 ? 1 : age <= 7 ? 2 : 3].items.push(item);
  }
  return groups.filter((g) => g.items.length > 0);
}
