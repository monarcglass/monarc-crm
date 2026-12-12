import type { Invoice } from "@prisma/client";
import { formatAud } from "@/lib/money";
import { formatDate } from "@/lib/format";
import { checkPaymentAction, sendInvoiceAction } from "@/modules/accounting/actions";

const STATUS = { NOT_SENT: "Not sent to MYOB yet", UNPAID: "Unpaid", PAID: "Paid" } as const;

export function InvoiceCard({ invoice, manage }: { invoice: Invoice; manage: boolean }) {
  return (
    <div className="card">
      <dl className="details" aria-label="Deposit invoice">
        <dt>Amount</dt><dd>{formatAud(invoice.amountCents)} inc GST</dd>
        <dt>Status</dt>
        <dd data-testid="invoice-status">
          <strong>{STATUS[invoice.status]}</strong>
          {invoice.status === "PAID" && invoice.paidOn && ` ${formatDate(invoice.paidOn)}`}
        </dd>
        {invoice.externalNumber && (<><dt>MYOB invoice</dt><dd>{invoice.externalNumber}</dd></>)}
        {invoice.status === "UNPAID" && invoice.balanceCents !== null && (
          <><dt>Balance due</dt><dd>{formatAud(invoice.balanceCents)}{invoice.dueDate && ` by ${formatDate(invoice.dueDate)}`}</dd></>
        )}
      </dl>
      {invoice.lastError && <p className="error" role="alert">{invoice.lastError}</p>}
      {manage && invoice.status === "NOT_SENT" && (
        <form action={sendInvoiceAction.bind(null, invoice.id)}><button className="secondary" type="submit">Send to MYOB</button></form>
      )}
      {manage && invoice.status === "UNPAID" && (
        <form action={checkPaymentAction.bind(null, invoice.id)}><button className="secondary" type="submit">Check payment</button></form>
      )}
    </div>
  );
}
