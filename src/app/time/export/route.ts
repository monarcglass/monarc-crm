import { currentUser } from "@/modules/auth/session";
import { weekCsv } from "@/modules/timesheets/service";
import { isIsoDate, weekStart } from "@/modules/timesheets/time";

/** Downloads a week's shifts as CSV for payroll. */
export async function GET(request: Request) {
  const user = await currentUser();
  if (!user) return new Response("Log in first.", { status: 401 });
  const week = new URL(request.url).searchParams.get("week") ?? "";
  if (!isIsoDate(week)) return new Response("Choose a week.", { status: 400 });
  const monday = weekStart(week);
  const csv = await weekCsv(user, monday);
  if (csv === null) return new Response("You cannot see everyone's hours.", { status: 403 });
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="hours-week-of-${monday}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
