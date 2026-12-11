"use client";

import { useActionState } from "react";
import { addUserAction } from "@/modules/users/actions";
import { ROLE_LABELS, ROLES } from "@/modules/auth/permissions";
import { MIN_PASSWORD_LENGTH } from "@/modules/auth/password";

export function AddUserForm() {
  const [state, action, pending] = useActionState(addUserAction, {});
  return (
    <form action={action} key={state.added}>
      <div className="grid">
        <div>
          <label htmlFor="name">Name</label>
          <input id="name" name="name" required />
        </div>
        <div>
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" required />
        </div>
        <div>
          <label htmlFor="role">Role</label>
          <select id="role" name="role" required defaultValue="">
            <option value="" disabled>Choose a role</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>{ROLE_LABELS[r]}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="password">Temporary password</label>
          <input id="password" name="password" type="text" minLength={MIN_PASSWORD_LENGTH} required autoComplete="off" />
        </div>
      </div>
      <p className="muted">At least {MIN_PASSWORD_LENGTH} characters. They set up two-factor on first login.</p>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      {state.added && <p className="ok" role="status">Added {state.added}.</p>}
      <button className="primary" type="submit" disabled={pending}>Add user</button>
    </form>
  );
}
