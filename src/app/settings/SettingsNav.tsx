import Link from "next/link";

export function SettingsNav({ current }: { current: "users" | "workers" | "website" | "quotes" | "accounting" }) {
  const item = (key: typeof current, href: string, label: string) =>
    key === current ? <strong>{label}</strong> : <Link href={href}>{label}</Link>;
  return (
    <nav aria-label="Settings" style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem 1rem", marginBottom: "1rem" }}>
      {item("users", "/settings/users", "Users")}
      {item("workers", "/settings/workers", "Workers")}
      {item("website", "/settings/website", "Website enquiries")}
      {item("quotes", "/settings/quotes", "Quotes & jobs")}
      {item("accounting", "/settings/accounting", "Accounting")}
    </nav>
  );
}
