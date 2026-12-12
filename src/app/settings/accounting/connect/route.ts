import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/modules/auth/session";
import { myobKeys, myobRedirectUri, myobScope } from "@/modules/accounting/connection";
import { MYOB_AUTH_BASE } from "@/modules/accounting/myob";

// Sends the director to MYOB to allow the CRM into the company file.
export async function GET(request: NextRequest) {
  await requirePermission("settings.manage");
  const keys = myobKeys();
  if (!keys) return NextResponse.redirect(new URL("/settings/accounting", request.url));
  const state = randomBytes(16).toString("hex");
  const url = new URL(`${MYOB_AUTH_BASE()}/account/authorize`);
  url.search = new URLSearchParams({
    client_id: keys.clientId,
    redirect_uri: myobRedirectUri(request.nextUrl.origin),
    response_type: "code",
    scope: myobScope(),
    state,
  }).toString();
  const res = NextResponse.redirect(url);
  res.cookies.set("myob_oauth_state", state, {
    httpOnly: true, sameSite: "lax", maxAge: 600, path: "/settings/accounting",
    secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "1",
  });
  return res;
}
