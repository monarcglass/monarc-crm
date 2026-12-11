/** Checks an Australian Business Number with the ATO checksum. Spaces are allowed. */
export function isValidAbn(input: string): boolean {
  const digits = input.replace(/\s/g, "");
  if (!/^\d{11}$/.test(digits)) return false;
  const weights = [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19];
  const nums = digits.split("").map(Number);
  nums[0] -= 1;
  return nums.reduce((sum, n, i) => sum + n * weights[i], 0) % 89 === 0;
}

/** Formats an ABN as "51 824 753 556". */
export function formatAbn(input: string): string {
  const d = input.replace(/\s/g, "");
  return `${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5, 8)} ${d.slice(8)}`;
}

export function clean(value: unknown): string | null {
  const s = String(value ?? "").trim();
  return s ? s : null;
}
