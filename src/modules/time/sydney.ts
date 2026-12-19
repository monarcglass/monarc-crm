// Clock times in Sydney time. Timesheet weeks run Monday to Sunday.
const TZ = "Australia/Sydney";

const partsFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});

function sydneyParts(d: Date) {
  const p = Object.fromEntries(partsFormat.formatToParts(d).map((x) => [x.type, x.value]));
  return { year: p.year, month: p.month, day: p.day, hour: p.hour, minute: p.minute, second: p.second };
}

/** How far Sydney is ahead of UTC at that moment, in ms (10 or 11 hours). */
function offsetMs(d: Date): number {
  const p = sydneyParts(d);
  const wall = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return wall - Math.floor(d.getTime() / 1000) * 1000;
}

const LOCAL = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/;

/** A Sydney wall time, "YYYY-MM-DD" or "YYYY-MM-DDTHH:mm", as the moment it happens. Null if malformed. */
export function fromSydney(local: string): Date | null {
  const m = LOCAL.exec(local);
  if (!m) return null;
  const [, y, mo, d, h = "00", mi = "00"] = m;
  const wall = Date.UTC(+y, +mo - 1, +d, +h, +mi);
  // Round trip: rejects 30 February, month 13, minute 99 and the like.
  if (Number.isNaN(wall) || new Date(wall).toISOString().slice(0, 16) !== `${y}-${mo}-${d}T${h}:${mi}`) return null;
  let t = wall - offsetMs(new Date(wall));
  t = wall - offsetMs(new Date(t)); // second pass settles daylight-saving changeovers
  return new Date(t);
}

/** A moment as "YYYY-MM-DDTHH:mm" in Sydney, for datetime-local inputs. */
export function toSydneyInput(d: Date): string {
  const p = sydneyParts(d);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** The Sydney date of a moment, as YYYY-MM-DD. */
export function sydneyDate(d: Date): string {
  return toSydneyInput(d).slice(0, 10);
}

/** "7:02 am" in Sydney. */
export function formatTime(d: Date): string {
  return new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true })
    .format(d)
    .replace(/\s+/g, " ");
}

/** "Mon 03/05" in Sydney: short enough for a timesheet row. */
export function formatDay(d: Date): string {
  return new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short", day: "2-digit", month: "2-digit" }).format(d);
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The Monday on or before a YYYY-MM-DD date. */
export function mondayOf(isoDate: string): string {
  const dow = new Date(`${isoDate}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(isoDate, -((dow + 6) % 7));
}

/** Start (inclusive) and end (exclusive) of the Sydney week starting that Monday. */
export function weekRange(monday: string): { from: Date; to: Date } {
  return { from: fromSydney(monday)!, to: fromSydney(addDays(monday, 7))! };
}

/** Minutes as decimal hours for payroll, e.g. 450 → "7.50". */
export function formatHours(minutes: number): string {
  return (minutes / 60).toFixed(2);
}
