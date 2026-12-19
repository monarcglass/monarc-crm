import { sealData, unsealData } from "iron-session";
import { getSetting, setSetting, SETTINGS } from "@/modules/settings/service";
import type { AccountingAdapter } from "./adapter";
import { listCompanyFiles, MyobAdapter, requestTokens, type MyobConfig, type MyobTokens, type TokenStore } from "./myob";

// Which accounting system, and its sign-in, live here. Keys stay in the server's
// environment; the MYOB sign-in is stored sealed with the server's secret.

const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set to at least 32 characters");
  return s;
};

export const myobTokenStore: TokenStore = {
  async get() {
    const sealed = await getSetting(SETTINGS.myobTokens);
    if (!sealed) return null;
    try {
      return (await unsealData<MyobTokens>(sealed, { password: secret(), ttl: 0 })) || null;
    } catch {
      return null;
    }
  },
  async set(tokens) {
    await setSetting(SETTINGS.myobTokens, await sealData(tokens, { password: secret(), ttl: 0 }));
  },
};

export function myobKeys() {
  const clientId = process.env.MYOB_CLIENT_ID ?? "";
  const clientSecret = process.env.MYOB_CLIENT_SECRET ?? "";
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export async function myobOptions() {
  return {
    companyFileId: (await getSetting(SETTINGS.myobCompanyFileId)) ?? "",
    incomeAccount: (await getSetting(SETTINGS.myobIncomeAccount)) ?? "",
    gstCode: (await getSetting(SETTINGS.myobGstCode)) ?? "GST",
  };
}

export async function saveMyobOptions(o: { companyFileId: string; incomeAccount: string; gstCode: string }) {
  await setSetting(SETTINGS.myobCompanyFileId, o.companyFileId);
  await setSetting(SETTINGS.myobIncomeAccount, o.incomeAccount);
  await setSetting(SETTINGS.myobGstCode, o.gstCode);
}

export type Connection =
  | { ready: true; adapter: AccountingAdapter }
  | { ready: false; reason: string };

let override: AccountingAdapter | null | undefined;
/** Tests swap in a stand-in accounting system here. */
export function useAccountingForTests(adapter: AccountingAdapter | null | undefined) {
  override = adapter;
}

/** The accounting system to talk to, or why there is none yet. */
export async function accountingConnection(): Promise<Connection> {
  if (override !== undefined) {
    return override ? { ready: true, adapter: override } : { ready: false, reason: "Accounting is not connected." };
  }
  const keys = myobKeys();
  if (!keys) return { ready: false, reason: "MYOB is not set up on the server yet." };
  if (!(await myobTokenStore.get())) return { ready: false, reason: "MYOB is not connected. A director can connect it in Settings → Accounting." };
  const options = await myobOptions();
  if (!options.companyFileId || !options.incomeAccount) {
    return { ready: false, reason: "Choose the MYOB company file and income account in Settings → Accounting." };
  }
  const cfg: MyobConfig = { ...keys, ...options };
  return { ready: true, adapter: new MyobAdapter(cfg, myobTokenStore) };
}

/** A current MYOB access token, refreshed if it has run out. */
async function freshMyobToken() {
  const keys = myobKeys();
  const tokens = await myobTokenStore.get();
  if (!keys || !tokens) return null;
  if (tokens.expiresAt - 60_000 > Date.now()) return tokens.accessToken;
  const fresh = await requestTokens(keys, { refreshToken: tokens.refreshToken });
  await myobTokenStore.set(fresh);
  return fresh.accessToken;
}

/** The company files the connected MYOB login can open. */
export async function myobCompanyFiles() {
  const keys = myobKeys();
  const token = await freshMyobToken();
  return keys && token ? listCompanyFiles(keys.clientId, token) : [];
}

export const myobRedirectUri = (origin: string) => `${(process.env.APP_URL || origin).replace(/\/$/, "")}/settings/accounting/callback`;
export const myobScope = () => process.env.MYOB_SCOPE || "CompanyFile";
