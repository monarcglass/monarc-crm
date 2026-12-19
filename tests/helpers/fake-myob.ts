// A stand-in for MYOB's API that answers the way MYOB does, for tests.
import { createServer, type Server } from "node:http";

export type FakeMyob = {
  url: string;
  customers: { UID: string; CompanyName: string; body: unknown }[];
  invoices: Map<string, { body: Record<string, unknown>; Number: string; Status: string; BalanceDueAmount: number; LastPaymentDate?: string }>;
  requests: { method: string; path: string; headers: Record<string, string | string[] | undefined> }[];
  /** Marks an invoice paid in full, as recording a payment in MYOB would. */
  pay(uid: string, on: string): void;
  close(): Promise<void>;
  validToken: string;
  refreshed: number;
  /** When true, reading an invoice back fails, as a MYOB outage straight after creating it would. */
  failInvoiceReads: boolean;
};

export async function startFakeMyob(port = 0, cf = "cf-1"): Promise<FakeMyob> {
  let next = 1;
  const fake: FakeMyob = {
    url: "",
    customers: [],
    invoices: new Map(),
    requests: [],
    validToken: "access-1",
    refreshed: 0,
    failInvoiceReads: false,
    pay(uid, on) {
      const inv = fake.invoices.get(uid)!;
      inv.Status = "Closed";
      inv.BalanceDueAmount = 0;
      inv.LastPaymentDate = `${on}T00:00:00`;
    },
    close: () => new Promise((r) => server.close(() => r())),
  };
  const server: Server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const raw = Buffer.concat(chunks).toString();
    const url = new URL(req.url!, "http://x");
    fake.requests.push({ method: req.method!, path: url.pathname + url.search, headers: req.headers });
    const send = (status: number, body?: unknown, headers: Record<string, string> = {}) => {
      res.writeHead(status, { "Content-Type": "application/json", ...headers });
      res.end(body === undefined ? "" : JSON.stringify(body));
    };

    if (url.pathname === "/oauth2/account/authorize" && req.method === "GET") {
      // The director allows access; MYOB sends them back with a code.
      const back = new URL(url.searchParams.get("redirect_uri")!);
      back.search = new URLSearchParams({ code: "code-123", state: url.searchParams.get("state") ?? "", businessId: cf }).toString();
      res.writeHead(302, { Location: back.toString() });
      return res.end();
    }
    if (url.pathname === "/oauth2/v1/authorize" && req.method === "POST") {
      const form = new URLSearchParams(raw);
      if (form.get("client_secret") !== "test-client-secret") return send(400, { error: "invalid_client" });
      if (form.get("grant_type") === "authorization_code" && form.get("code") !== "code-123") return send(400, { error: "invalid_grant" });
      fake.refreshed++;
      fake.validToken = `access-${fake.refreshed + 1}`;
      return send(200, { access_token: fake.validToken, refresh_token: `refresh-${fake.refreshed}`, expires_in: "1200" });
    }
    if (req.headers.authorization !== `Bearer ${fake.validToken}`) return send(401, { Errors: [{ Message: "Access denied" }] });
    if (req.headers["x-myobapi-key"] !== "test-client-id") return send(403, {});

    const base = `/accountright/${cf}`;
    if (url.pathname === "/accountright/") return send(200, [{ Id: cf, Name: "MONARC Glass & Aluminium" }]);
    if (!url.pathname.startsWith(base)) return send(404, {});
    const path = url.pathname.slice(base.length);
    const filter = url.searchParams.get("$filter") ?? "";
    if (path === "/GeneralLedger/TaxCode") return send(200, { Items: filter.includes("'GST'") ? [{ UID: "tax-gst" }] : [] });
    if (path === "/GeneralLedger/Account") return send(200, { Items: filter.includes("'4-1000'") ? [{ UID: "acc-4-1000" }] : [] });
    if (path === "/Contact/Customer" && req.method === "GET") {
      const name = /CompanyName eq '(.*)'/.exec(filter)?.[1]?.replace(/''/g, "'");
      return send(200, { Items: fake.customers.filter((c) => c.CompanyName === name).map((c) => ({ UID: c.UID })) });
    }
    if (path === "/Contact/Customer" && req.method === "POST") {
      const body = JSON.parse(raw);
      const UID = `cust-${next++}`;
      fake.customers.push({ UID, CompanyName: body.CompanyName, body });
      return send(201, undefined, { Location: `${fake.url}${base}/Contact/Customer/${UID}` });
    }
    if (path === "/Sale/Invoice/Service" && req.method === "POST") {
      const body = JSON.parse(raw);
      const UID = `inv-${next++}`;
      const total = body.Lines.reduce((n: number, l: { Total: number }) => n + l.Total, 0);
      fake.invoices.set(UID, { body, Number: String(fake.invoices.size + 1).padStart(8, "0"), Status: "Open", BalanceDueAmount: total });
      return send(201, undefined, { Location: `${fake.url}${base}/Sale/Invoice/Service/${UID}` });
    }
    const m = /^\/Sale\/Invoice\/Service\/(.+)$/.exec(path);
    if (m && fake.failInvoiceReads) return send(503, {});
    if (m && fake.invoices.has(m[1])) {
      const inv = fake.invoices.get(m[1])!;
      return send(200, { UID: m[1], Number: inv.Number, Status: inv.Status, BalanceDueAmount: inv.BalanceDueAmount,
        LastPaymentDate: inv.LastPaymentDate ?? null, Terms: { DueDate: "2027-02-04T00:00:00" } });
    }
    return send(404, {});
  });
  await new Promise<void>((r) => server.listen(port, "127.0.0.1", () => r()));
  const addr = server.address();
  fake.url = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : port}`;
  return fake;
}
