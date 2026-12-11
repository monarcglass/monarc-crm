import { describe, expect, it } from "vitest";
import { formatAud, formatAudWhole, parseAudToCents } from "@/lib/money";

describe("AUD amounts", () => {
  it("reads typed amounts as cents", () => {
    expect(parseAudToCents("45000")).toBe(4_500_000);
    expect(parseAudToCents("$45,000.50")).toBe(4_500_050);
    expect(parseAudToCents("")).toBeNull();
    expect(parseAudToCents("abc")).toBeNaN();
    expect(parseAudToCents("-5")).toBeNaN();
  });

  it("formats cents as AUD", () => {
    expect(formatAud(4_500_050)).toBe("$45,000.50");
    expect(formatAudWhole(4_500_050)).toBe("$45,001");
  });
});
