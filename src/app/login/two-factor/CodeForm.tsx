"use client";

import { useActionState } from "react";
import { verifyTwoFactor } from "@/modules/auth/actions";

export function CodeForm() {
  const [state, action, pending] = useActionState(verifyTwoFactor, {});
  return (
    <form action={action}>
      <label htmlFor="code">6-digit code</label>
      <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" required />
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button className="primary" type="submit" disabled={pending}>Log in</button>
    </form>
  );
}
