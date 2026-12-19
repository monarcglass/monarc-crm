import { AccountingError, type AccountingAdapter, type CreatedInvoice, type CustomerDetails, type InvoiceDraft, type PaymentStatus } from "./adapter";

// MYOB Business (AccountRight) API, version 2.
export const MYOB_API_BASE = () => process.env.MYOB_API_BASE ?? "https://api.myob.com/accountright";
export const MYOB_AUTH_BASE = () => process.env.MYOB_AUTH_BASE ?? "https://secure.myob.com/oauth2";

export type MyobTokens = { accessToken: string; refreshToken: string; expiresAt: number };
export type TokenStore = { get(): Promise<MyobTokens | null>; set(tokens: MyobTokens): Promise<void> };
export type MyobConfig = {
  clientId: string;
  clientSecret: string;
  companyFileId: string;
  /** Income account for deposits, as MYOB shows it, e.g. 4-1000. */
  incomeAccount: string;
  /** Tax code for GST sales, usually GST. */
  gstCode: string;
};
type Fetch = typeof fetch;

const odataString = (s: string) => `'${s.replace(/'/g, "''")}'`;
const myobDate = (d: Date) => `${d.toISOString().slice(0, 10)}T00:00:00`;
const toCents = (n: unknown) => Math.round(Number(n ?? 0) * 100);
const parseDate = (s: unknown) => (typeof s === "string" && s ? new Date(`${s.slice(0, 10)}T00:00:00Z`) : null);

/** Exchanges an authorisation code, or a refresh token, for tokens. */
export async function requestTokens(
  cfg: Pick<MyobConfig, "clientId" | "clientSecret">,
  grant: { code: string; redirectUri: string } | { refreshToken: string },
  http: Fetch = fetch,
): Promise<MyobTokens> {
  const body = new URLSearchParams({ client_id: cfg.clientId, client_secret: cfg.clientSecret });
  if ("code" in grant) {
    body.set("grant_type", "authorization_code");
    body.set("code", grant.code);
    body.set("redirect_uri", grant.redirectUri);
  } else {
    body.set("grant_type", "refresh_token");
    body.set("refresh_token", grant.refreshToken);
  }
  const res = await http(`${MYOB_AUTH_BASE()}/v1/authorize`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new AccountingError(`MYOB sign-in failed (${res.status}). Reconnect MYOB in Settings → Accounting.`);
  const json = await res.json();
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    expiresAt: Date.now() + Number(json.expires_in ?? 1200) * 1000,
  };
}

export class MyobAdapter implements AccountingAdapter {
  readonly name = "MYOB";
  private uids = new Map<string, string>();

  constructor(private cfg: MyobConfig, private tokens: TokenStore, private http: Fetch = fetch) {}

  private async accessToken(force = false) {
    const current = await this.tokens.get();
    if (!current) throw new AccountingError("MYOB is not connected. A director can connect it in Settings → Accounting.");
    if (!force && current.expiresAt - 60_000 > Date.now()) return current.accessToken;
    const fresh = await requestTokens(this.cfg, { refreshToken: current.refreshToken }, this.http);
    await this.tokens.set(fresh);
    return fresh.accessToken;
  }

  /** Calls the company file. Refreshes the sign-in once if MYOB says it has expired. */
  async call(path: string, init: { method?: string; body?: unknown } = {}, retried = false): Promise<Response> {
    const res = await this.http(`${MYOB_API_BASE()}/${this.cfg.companyFileId}${path}`, {
      method: init.method ?? "GET",
      headers: {
        Authorization: `Bearer ${await this.accessToken(retried)}`,
        "x-myobapi-key": this.cfg.clientId,
        "x-myobapi-version": "v2",
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
    if (res.status === 401 && !retried) return this.call(path, init, true);
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      let detail = "";
      try {
        detail = JSON.parse(text)?.Errors?.map((e: { Message?: string }) => e.Message).filter(Boolean).join(" ") ?? "";
      } catch { /* not JSON */ }
      throw new AccountingError(`MYOB refused the request (${res.status})${detail ? `: ${detail}` : "."}`);
    }
    return res;
  }

  private async findUid(path: string, filter: string, what: string) {
    const cached = this.uids.get(path + filter);
    if (cached) return cached;
    const json = await (await this.call(`${path}?$filter=${encodeURIComponent(filter)}`)).json();
    const uid = json?.Items?.[0]?.UID;
    if (!uid) throw new AccountingError(`${what} was not found in the MYOB company file. Check Settings → Accounting.`);
    this.uids.set(path + filter, uid);
    return uid as string;
  }

  private taxCodeUid() {
    return this.findUid("/GeneralLedger/TaxCode", `Code eq ${odataString(this.cfg.gstCode)}`, `Tax code ${this.cfg.gstCode}`);
  }

  private incomeAccountUid() {
    return this.findUid("/GeneralLedger/Account", `DisplayID eq ${odataString(this.cfg.incomeAccount)}`, `Account ${this.cfg.incomeAccount}`);
  }

  /** Reads the new record's id from the Location header MYOB returns. */
  private createdUid(res: Response) {
    const uid = res.headers.get("Location")?.split("/").pop();
    if (!uid) throw new AccountingError("MYOB did not return the new record.");
    return uid;
  }

  async ensureCustomer(c: CustomerDetails): Promise<string> {
    if (c.existingRef) return c.existingRef;
    const found = await (await this.call(`/Contact/Customer?$filter=${encodeURIComponent(`CompanyName eq ${odataString(c.name)}`)}`)).json();
    if (found?.Items?.[0]?.UID) return found.Items[0].UID;
    const tax = { UID: await this.taxCodeUid() };
    const res = await this.call("/Contact/Customer", {
      method: "POST",
      body: {
        CompanyName: c.name.slice(0, 50),
        IsIndividual: false,
        IsActive: true,
        SellingDetails: { ABN: c.abn ?? undefined, TaxCode: tax, FreightTaxCode: tax },
      },
    });
    return this.createdUid(res);
  }

  async createInvoice(d: InvoiceDraft): Promise<CreatedInvoice> {
    const res = await this.call("/Sale/Invoice/Service", {
      method: "POST",
      body: {
        Date: myobDate(d.date),
        Customer: { UID: d.customerRef },
        CustomerPurchaseOrderNumber: d.reference.slice(0, 20),
        IsTaxInclusive: true,
        JournalMemo: d.description.slice(0, 255),
        Lines: [{
          Type: "Transaction",
          Description: d.description,
          Total: d.amountCentsIncGst / 100,
          Account: { UID: await this.incomeAccountUid() },
          TaxCode: { UID: await this.taxCodeUid() },
        }],
      },
    });
    const externalId = this.createdUid(res);
    // MYOB now holds the invoice. If reading its number back fails, still report it as
    // created: throwing here would leave it "not sent" and a retry would raise it twice.
    try {
      const saved = await (await this.call(`/Sale/Invoice/Service/${externalId}`)).json();
      return { externalId, externalNumber: String(saved?.Number ?? "") };
    } catch {
      return { externalId, externalNumber: "" };
    }
  }

  async paymentStatus(externalId: string): Promise<PaymentStatus> {
    const inv = await (await this.call(`/Sale/Invoice/Service/${externalId}`)).json();
    const balanceCents = toCents(inv?.BalanceDueAmount);
    return {
      paid: inv?.Status === "Closed" || balanceCents <= 0,
      balanceCents,
      dueDate: parseDate(inv?.Terms?.DueDate),
      paidOn: parseDate(inv?.LastPaymentDate),
      externalNumber: String(inv?.Number ?? ""),
    };
  }
}

/** The company files this MYOB login can open, for the director to choose from. */
export async function listCompanyFiles(clientId: string, accessToken: string, http: Fetch = fetch) {
  const res = await http(`${MYOB_API_BASE()}/`, {
    headers: { Authorization: `Bearer ${accessToken}`, "x-myobapi-key": clientId, "x-myobapi-version": "v2", Accept: "application/json" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new AccountingError(`MYOB refused the request (${res.status}).`);
  const files = (await res.json()) as { Id: string; Name: string }[];
  return files.map((f) => ({ id: f.Id, name: f.Name }));
}
