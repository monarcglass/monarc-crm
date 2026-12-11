import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/modules/auth/session";
import { newTwoFactorSecret, twoFactorQrCode } from "@/modules/auth/two-factor";
import { CodeForm } from "./CodeForm";

export default async function TwoFactorPage() {
  const session = await getSession();
  if (session.stage === "full") redirect("/");
  if (session.stage !== "pending" || !session.userId) redirect("/login");
  let user = await db.user.findUnique({ where: { id: session.userId } });
  if (!user || !user.active) redirect("/login");

  // First login: create a secret for the user to add to their authenticator app.
  if (!user.totpEnabled && !user.totpSecret) {
    user = await db.user.update({
      where: { id: user.id },
      data: { totpSecret: newTwoFactorSecret() },
    });
  }

  const settingUp = !user.totpEnabled;
  const qr = settingUp ? await twoFactorQrCode(user.email, user.totpSecret!) : null;

  return (
    <main>
      <div className="card narrow">
        <h1>{settingUp ? "Set up two-factor" : "Two-factor code"}</h1>
        {settingUp ? (
          <>
            <p>
              Scan this code with an authenticator app (Google Authenticator or Microsoft
              Authenticator), then enter the 6-digit code it shows.
            </p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr!} alt="Two-factor QR code" width={220} height={220} />
            <p className="muted">
              Can&apos;t scan? Enter this key in the app:{" "}
              <code className="secret" data-testid="totp-secret">{user.totpSecret}</code>
            </p>
          </>
        ) : (
          <p>Enter the 6-digit code from your authenticator app.</p>
        )}
        <CodeForm />
      </div>
    </main>
  );
}
