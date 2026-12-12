import type { User } from "@prisma/client";
import { can } from "@/modules/auth/permissions";
import { getSetting, setSetting, SETTINGS } from "@/modules/settings/service";

// Job numbers follow a format kept in settings. {YYYY} is the year and
// {NNNN} a running number that restarts each year (more N's, more digits).
export const DEFAULT_JOB_NUMBER_FORMAT = "J-{YYYY}-{NNNN}";

export class NumberFormatError extends Error {}

export function checkFormat(format: string): string {
  const f = format.trim().toUpperCase();
  const counters = f.match(/\{N+\}/g) ?? [];
  if (counters.length !== 1) throw new NumberFormatError("The format needs one running number, e.g. {NNNN}.");
  if (/\{(?!YYYY\}|N+\})[^}]*\}/.test(f)) throw new NumberFormatError("Only {YYYY} and {NNNN} can go in braces.");
  if (!/^[A-Z0-9{}\-/_.]+$/.test(f) || f.length > 30) {
    throw new NumberFormatError("Use letters, numbers, - / _ . and the {YYYY} and {NNNN} parts, 30 characters at most.");
  }
  return f;
}

export function formatNumber(format: string, year: number, seq: number): string {
  return format.replace("{YYYY}", String(year)).replace(/\{(N+)\}/, (_, n: string) => String(seq).padStart(n.length, "0"));
}

/** The next number given the numbers already used. */
export function nextNumber(format: string, year: number, existing: string[]): string {
  const [before, after] = format.replace("{YYYY}", String(year)).split(/\{N+\}/);
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  const pattern = new RegExp(`^${esc(before)}(\\d+)${esc(after)}$`);
  const max = existing.reduce((m, n) => Math.max(m, Number(n.match(pattern)?.[1] ?? 0)), 0);
  return formatNumber(format, year, max + 1);
}

export async function jobNumberFormat(): Promise<string> {
  const saved = await getSetting(SETTINGS.jobNumberFormat);
  try {
    return saved ? checkFormat(saved) : DEFAULT_JOB_NUMBER_FORMAT;
  } catch {
    return DEFAULT_JOB_NUMBER_FORMAT;
  }
}

export async function setJobNumberFormat(actor: Pick<User, "role">, format: string): Promise<void> {
  if (!can(actor.role, "settings.manage")) throw new NumberFormatError("You cannot change settings.");
  await setSetting(SETTINGS.jobNumberFormat, checkFormat(format));
}
