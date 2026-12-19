// MONARC formats: dates DD/MM/YYYY, Australian time.
export function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("en-AU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Australia/Sydney",
  }).format(date);
}

/** Today's date in Sydney as YYYY-MM-DD, for date inputs. */
export function todayInSydney(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date());
}

/** A YYYY-MM-DD date as the UTC midnight that date-only database columns use. */
export function dateOnly(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00Z`);
}

/**
 * Reads a YYYY-MM-DD form field as a date-only value: null if blank, "bad" if it is not
 * a real date (31 February is refused, not rolled over to March).
 */
export function parseDateOnly(input: string): Date | null | "bad" {
  if (!input) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input)) return "bad";
  const d = dateOnly(input);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== input ? "bad" : d;
}

/** Whole days from one date-only value to another. */
export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}
