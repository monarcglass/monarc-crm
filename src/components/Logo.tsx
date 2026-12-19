/* eslint-disable @next/next/no-img-element */
/**
 * The MONARC Glass & Aluminium logo, from the brand package (docs/samples/).
 * The full logo needs at least 250 px of width to stay legible, so tight spots such as
 * the header bar use the symbol alone. The full logo is for white cards.
 */
export function Logo({ kind = "symbol" }: { kind?: "symbol" | "full" }) {
  if (kind === "symbol") {
    return <img className="logo" src="/monarc-symbol.svg" alt="MONARC Glass & Aluminium" width={41} height={32} />;
  }
  return <img className="logo full" src="/monarc-logo.svg" alt="MONARC Glass & Aluminium" width={300} height={55} />;
}
