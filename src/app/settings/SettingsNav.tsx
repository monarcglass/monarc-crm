import Link from "next/link";

export function SettingsNav({ current }: { current: "users" | "website" | "quotes" }) {
  const item = (key: typeof current, href: string, label: string) =>
    key === current ? <strong>{label}</strong> : <Link href={href}>{label}</Link>;
  return (
    <nav aria-label="Settings" style={{ display: "flex", gap: "1rem", marginBottom: "1rem" }}>
      {item("users", "/settings/users", "Users")}
      {item("website", "/settings/website", "Website enquiries")}
      {item("quotes", "/settings/quotes", "Quotes & jobs")}
    </nav>
  );
}
