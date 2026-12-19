import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission } from "@/modules/auth/session";
import { isIsoDate, sydneyDate, weekStart } from "@/modules/timesheets/time";
import { AppHeader } from "@/components/AppHeader";
import { ShiftForm } from "../../ShiftForm";

export default async function NewShiftPage({ searchParams }: { searchParams: Promise<{ user?: string; date?: string }> }) {
  const user = await requirePermission("time.all");
  const params = await searchParams;
  const person = params.user ? await db.user.findUnique({ where: { id: params.user } }) : null;
  if (!person) redirect("/time");
  const today = sydneyDate(new Date());
  const date = params.date && isIsoDate(params.date) && params.date <= today ? params.date : today;
  return (
    <>
      <AppHeader user={user} />
      <main>
        <p><Link href={`/time?user=${person.id}&week=${weekStart(date)}`}>← Hours</Link></p>
        <h1>Add missed shift for {person.name}</h1>
        <div className="card">
          <ShiftForm userId={person.id} today={today} current={{ date, clockOn: "", clockOff: "" }} />
        </div>
      </main>
    </>
  );
}
