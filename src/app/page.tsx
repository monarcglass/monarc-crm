import { requireUser } from "@/modules/auth/session";
import { AppHeader } from "@/components/AppHeader";

export default async function Home() {
  const user = await requireUser();
  return (
    <>
      <AppHeader user={user} />
      <main>
        <h1>Welcome, {user.name}</h1>
        <p className="muted">Leads, quotes and jobs arrive in the next build steps.</p>
      </main>
    </>
  );
}
