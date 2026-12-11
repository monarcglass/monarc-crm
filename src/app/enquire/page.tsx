import type { Metadata } from "next";
import { EnquiryForm } from "./EnquiryForm";

export const metadata: Metadata = { title: "Enquire | MONARC Glass & Aluminium" };

// Public page: no login. Linked from, or embedded in, the MONARC website.
export default function EnquirePage() {
  return (
    <main>
      <div className="card" style={{ maxWidth: 640, margin: "0 auto" }}>
        <p className="wordmark" style={{ color: "#c4a878", margin: 0 }}>MONARC</p>
        <h1 style={{ marginTop: "0.5rem" }}>Enquire about windows and doors</h1>
        <EnquiryForm />
      </div>
    </main>
  );
}
