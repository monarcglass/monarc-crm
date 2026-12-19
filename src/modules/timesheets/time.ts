// Sydney wall-clock helpers for shifts. Shifts are stored as exact instants (UTC);
// days and weeks are Sydney days, Monday to Sunday, daylight saving included.
const ZONE = "Australia/Sydney";

const isoDateFmt = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE });
const hhmmFmt = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const clockFmt = new Intl.DateTimeFormat("en-AU", { timeZone: ZONE, hour: "numeric", minute: "2-digit", hour12: true });
const offsetFmt = new Intl.DateTimeFormat("en-US", { timeZone: ZONE, timeZoneName: "longOffset" });

/** The Sydney date of an instant, as YYYY-MM-DD. */
export const sydneyDate = (at: Date) => isoDateFmt.format(at);
/** The Sydney time of an instant, as HH:MM (24-hour), for time inputs. */
export const sydneyHhmm = (at: Date) => hhmmFmt.format(at);
/** The Sydney time of an instant for people to read, e.g. "7:02 am". */
export const formatClock = (at: Date) => clockFmt.format(at).replace(/\s?([ap])\.?m\.?/i, " $1m").toLowerCase();

/** Minutes Sydney is ahead of UTC at an instant (600 or 660). */
function offsetMinutes(at: Date): number {
  const name = offsetFmt.formatToParts(at).find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  const m = /GMT([+-])(\d{2}):(\d{2})/.exec(name);
  return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
}

/** The instant a Sydney date (YYYY-MM-DD) and time (HH:MM) name. */
export function sydneyToUtc(isoDate: string, hhmm: string): Date {
  const [y, mo, d] = isoDate.split("-").map(Number);
  const [h, mi] = hhmm.split(":").map(Number);
  const asUtc = Date.UTC(y, mo - 1, d, h, mi);
  // Guess with the offset at that moment, then correct once in case the guess crossed a change.
  let at = new Date(asUtc - offsetMinutes(new Date(asUtc)) * 60_000);
  at = new Date(asUtc - offsetMinutes(at) * 60_000);
  return at;
}

export function isIsoDate(s: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}

export function isHhmm(s: string) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The Monday of the week a date falls in. */
export function weekStart(isoDate: string): string {
  const day = new Date(`${isoDate}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(isoDate, -((day + 6) % 7));
}

/** The seven dates of a week, Monday first. */
export const weekDates = (monday: string) => Array.from({ length: 7 }, (_, i) => addDays(monday, i));

/** A number of minutes for people to read, e.g. "7h 45m". */
export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
}

/** Minutes as decimal hours for payroll, e.g. 465 → "7.75". */
export const decimalHours = (minutes: number) => (minutes / 60).toFixed(2);

/** YYYY-MM-DD → DD/MM/YYYY. */
export const ddmmyyyy = (isoDate: string) => isoDate.split("-").reverse().join("/");
