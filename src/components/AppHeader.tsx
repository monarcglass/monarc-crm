import Link from "next/link";
import type { User } from "@prisma/client";
import { can, ROLE_LABELS } from "@/modules/auth/permissions";
import { canSeeJobs } from "@/modules/jobs/service";
import { logout } from "@/modules/auth/actions";
import { Logo } from "@/components/Logo";

export function AppHeader({ user }: { user: User }) {
  return (
    <header className="bar">
      <Link href="/" className="home"><Logo /></Link>
      <nav>
        {(can(user.role, "leads.manage") || can(user.role, "leads.all")) && <Link href="/leads">Leads</Link>}
        {canSeeJobs(user) && <Link href="/jobs">Jobs</Link>}
        {can(user.role, "time.view") && <Link href="/timesheets">Timesheets</Link>}
        {can(user.role, "contacts.view") && <Link href="/companies">Companies</Link>}
        {can(user.role, "contacts.view") && <Link href="/contacts">Contacts</Link>}
        {can(user.role, "settings.manage") && <Link href="/settings/users">Settings</Link>}
        <span className="who">
          {user.name} · {ROLE_LABELS[user.role]}
        </span>
        <form action={logout}>
          <button className="link" type="submit">Log out</button>
        </form>
      </nav>
    </header>
  );
}
