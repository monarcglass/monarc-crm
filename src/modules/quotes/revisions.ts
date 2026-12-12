// Revisions run A, B, ... Z, AA, AB ... The latest revision is the one that counts.

/** Orders revisions: negative if a comes before b. */
export function compareRevisions(a: string, b: string): number {
  return a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
}

/** The letter after this one: A → B, Z → AA. */
export function nextRevision(revision: string): string {
  const chars = revision.split("");
  for (let i = chars.length - 1; i >= 0; i--) {
    if (chars[i] !== "Z") {
      chars[i] = String.fromCharCode(chars[i].charCodeAt(0) + 1);
      return chars.join("");
    }
    chars[i] = "A";
  }
  return "A" + chars.join("");
}

/** Marks which quote rows are the latest revision of their number. */
export function markLatest<T extends { number: string; revision: string }>(quotes: T[]): (T & { isLatest: boolean })[] {
  const latest = new Map<string, string>();
  for (const q of quotes) {
    const current = latest.get(q.number);
    if (!current || compareRevisions(q.revision, current) > 0) latest.set(q.number, q.revision);
  }
  return quotes.map((q) => ({ ...q, isLatest: latest.get(q.number) === q.revision }));
}
