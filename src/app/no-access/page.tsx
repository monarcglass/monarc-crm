import Link from "next/link";
import { requireUser } from "@/modules/auth/session";
import { AppHeader } from "@/components/AppHeader";

export default async function NoAccess() {
  const user = await requireUser();
  return (
    <>
      <AppHeader user={user} />
      <main>
        <h1>No access</h1>
        <p>Your role does not have access to that page.</p>
        <Link href="/">Back to home</Link>
      </main>
    </>
  );
}
