"use client";

import { useActionState } from "react";
import { loginWithPassword } from "@/modules/auth/actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(loginWithPassword, {});
  return (
    <form action={action}>
      <label htmlFor="email">Email</label>
      <input id="email" name="email" type="email" autoComplete="username" required />
      <label htmlFor="password">Password</label>
      <input id="password" name="password" type="password" autoComplete="current-password" required />
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button className="primary" type="submit" disabled={pending}>Continue</button>
    </form>
  );
}
