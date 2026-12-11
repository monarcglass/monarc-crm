import { redirect } from "next/navigation";
import { currentUser } from "@/modules/auth/session";
import { LoginForm } from "./LoginForm";

export default async function LoginPage() {
  if (await currentUser()) redirect("/");
  return (
    <main>
      <div className="card narrow">
        <p className="wordmark" style={{ color: "#c4a878" }}>MONARC</p>
        <h1>Log in</h1>
        <LoginForm />
      </div>
    </main>
  );
}
