import { redirect } from "next/navigation";
import { currentUser } from "@/modules/auth/session";
import { LoginForm } from "./LoginForm";
import { Logo } from "@/components/Logo";

export default async function LoginPage() {
  if (await currentUser()) redirect("/");
  return (
    <main>
      <div className="card narrow">
        <Logo kind="full" />
        <h1>Log in</h1>
        <LoginForm />
      </div>
    </main>
  );
}
