const DAY_MS = 24 * 60 * 60 * 1000;

/** Today's date in UTC as "YYYY-MM-DD". */
export function today(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
}

/** Rejects wrong formats and impossible dates such as 2026-02-31. */
export function isRealDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const ms = Date.parse(date);
  return !Number.isNaN(ms) && today(ms) === date;
}
