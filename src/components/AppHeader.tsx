import Link from "next/link";
import type { User } from "@prisma/client";
import { can, ROLE_LABELS } from "@/modules/auth/permissions";
import { logout } from "@/modules/auth/actions";

export function AppHeader({ user }: { user: User }) {
  return (
    <header className="bar">
      <Link href="/" className="wordmark">MONARC</Link>
      <nav>
        {can(user.role, "settings.manage") && <Link href="/settings/users">Settings</Link>}
        <span className="muted" style={{ color: "#bbb" }}>
          {user.name} · {ROLE_LABELS[user.role]}
        </span>
        <form action={logout}>
          <button className="link" type="submit">Log out</button>
        </form>
      </nav>
    </header>
  );
}
