// MONARC formats: dates DD/MM/YYYY, Australian time.
export function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("en-AU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Australia/Sydney",
  }).format(date);
}

/** Today's date in Sydney as YYYY-MM-DD, for date inputs. */
export function todayInSydney(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date());
}
