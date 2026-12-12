// Sends any deposit invoices not yet in MYOB and reads back payments.
// Run on a schedule (e.g. nightly): npm run accounting:sync
import { syncAccounting } from "@/modules/accounting/invoices";
import { db } from "@/lib/db";

syncAccounting()
  .then(({ sent, checked }) => console.log(`Accounting sync: tried to send ${sent}, checked ${checked} for payment.`))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
