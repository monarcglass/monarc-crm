// The one doorway to the accounting system. MYOB is the first connector;
// Xero (or another) can be added later by writing another class like MyobAdapter.

export class AccountingError extends Error {}

export type CustomerDetails = {
  name: string;
  abn?: string | null;
  /** The customer card already linked to this company, if any. */
  existingRef?: string | null;
};

export type InvoiceDraft = {
  customerRef: string;
  /** Our reference shown on the invoice, e.g. the job number. Up to 20 characters. */
  reference: string;
  description: string;
  date: Date;
  /** AUD including GST. */
  amountCentsIncGst: number;
};

export type CreatedInvoice = { externalId: string; externalNumber: string };

export type PaymentStatus = {
  paid: boolean;
  balanceCents: number;
  dueDate: Date | null;
  paidOn: Date | null;
  /** The invoice number, so one that could not be read when it was created is filled in later. */
  externalNumber: string;
};

export interface AccountingAdapter {
  readonly name: string;
  /** Finds or creates the customer card and returns its id. */
  ensureCustomer(customer: CustomerDetails): Promise<string>;
  createInvoice(draft: InvoiceDraft): Promise<CreatedInvoice>;
  paymentStatus(externalId: string): Promise<PaymentStatus>;
}
