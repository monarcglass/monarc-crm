// Currency is AUD. Amounts are stored as whole cents to avoid rounding errors.

const aud = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" });
const audWhole = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 });

/** "$12,500.00" */
export function formatAud(cents: number): string {
  return aud.format(cents / 100);
}

/** "$12,500" for boards and summaries. */
export function formatAudWhole(cents: number): string {
  return audWhole.format(Math.round(cents / 100));
}

/** Reads "12500", "12,500.50" or "$12,500" as cents. Returns null if blank, NaN if not a number. */
export function parseAudToCents(input: string): number | null {
  const s = input.replace(/[$,\s]/g, "");
  if (!s) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return NaN;
  return Math.round(Number(s) * 100);
}
