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

/** The most an amount can be: cents are stored in 32-bit columns ($20,000,000.00 is far above any job). */
export const MAX_CENTS = 2_000_000_000;

/** Reads "12500", "12,500.50" or "$12,500" as cents. Returns null if blank, NaN if not a number or too large. */
export function parseAudToCents(input: string): number | null {
  const s = input.replace(/[$,\s]/g, "");
  if (!s) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return NaN;
  const cents = Math.round(Number(s) * 100);
  return cents > MAX_CENTS ? NaN : cents;
}

/** Like parseAudToCents but allows a minus sign (a credit). Returns null if blank, not a number or too large. */
export function parseSignedAudToCents(input: string): number | null {
  const s = input.replace(/[$,\s]/g, "");
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return null;
  const cents = Math.round(Number(s) * 100);
  return Math.abs(cents) > MAX_CENTS ? null : cents;
}
