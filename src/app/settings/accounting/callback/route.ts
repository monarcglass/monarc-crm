import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/modules/auth/session";
import { myobKeys, myobRedirectUri, myobTokenStore } from "@/modules/accounting/connection";
import { requestTokens } from "@/modules/accounting/myob";
import { setSetting, SETTINGS } from "@/modules/settings/service";

// MYOB sends the director back here after they allow access.
export async function GET(request: NextRequest) {
  await requirePermission("settings.manage");
  const back = (result: string) => {
    const res = NextResponse.redirect(new URL(`/settings/accounting?myob=${result}`, request.url));
    res.cookies.delete({ name: "myob_oauth_state", path: "/settings/accounting" });
    return res;
  };
  const params = request.nextUrl.searchParams;
  const keys = myobKeys();
  const code = params.get("code");
  const state = request.cookies.get("myob_oauth_state")?.value;
  if (!keys || !code || !state || params.get("state") !== state) return back("failed");
  try {
    await myobTokenStore.set(await requestTokens(keys, { code, redirectUri: myobRedirectUri(request.nextUrl.origin) }));
  } catch {
    return back("failed");
  }
  const businessId = params.get("businessId");
  if (businessId) await setSetting(SETTINGS.myobCompanyFileId, businessId);
  return back("connected");
}
