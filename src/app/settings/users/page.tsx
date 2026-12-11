import { requirePermission } from "@/modules/auth/session";
import { ROLE_LABELS } from "@/modules/auth/permissions";
import { listUsers } from "@/modules/users/service";
import { formatDate } from "@/lib/format";
import { AppHeader } from "@/components/AppHeader";
import { AddUserForm } from "./AddUserForm";
import { SettingsNav } from "../SettingsNav";

export default async function UsersSettingsPage() {
  const user = await requirePermission("settings.manage");
  const users = await listUsers();
  return (
    <>
      <AppHeader user={user} />
      <main>
        <h1>Settings: users</h1>
        <SettingsNav current="users" />
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Add a user</h2>
          <AddUserForm />
        </div>
        <h2>Users</h2>
        <div className="card" style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr><th>Name</th><th>Email</th><th>Role</th><th>Two-factor</th><th>Added</th></tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>{u.name}</td>
                  <td>{u.email}</td>
                  <td>{ROLE_LABELS[u.role]}</td>
                  <td>{u.totpEnabled ? "On" : "Not set up yet"}</td>
                  <td>{formatDate(u.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>
    </>
  );
}
