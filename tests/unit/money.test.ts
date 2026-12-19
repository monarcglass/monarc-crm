import { describe, expect, it } from "vitest";
import { formatAud, formatAudWhole, parseAudToCents, parseSignedAudToCents } from "@/lib/money";
import { parseDateOnly } from "@/lib/format";

describe("AUD amounts", () => {
  it("reads typed amounts as cents", () => {
    expect(parseAudToCents("45000")).toBe(4_500_000);
    expect(parseAudToCents("$45,000.50")).toBe(4_500_050);
    expect(parseAudToCents("")).toBeNull();
    expect(parseAudToCents("abc")).toBeNaN();
    expect(parseAudToCents("-5")).toBeNaN();
  });

  it("refuses amounts too large to store, rather than failing on save", () => {
    expect(parseAudToCents("20000000")).toBe(2_000_000_000);
    expect(parseAudToCents("20000000.01")).toBeNaN();
    expect(parseAudToCents("250000000")).toBeNaN();
  });

  it("reads credits with a minus sign, within the same limit", () => {
    expect(parseSignedAudToCents("850")).toBe(85_000);
    expect(parseSignedAudToCents("-$200.50")).toBe(-20_050);
    for (const bad of ["", "abc", "25000000", "-25000000"]) expect(parseSignedAudToCents(bad)).toBeNull();
  });

  it("formats cents as AUD", () => {
    expect(formatAud(4_500_050)).toBe("$45,000.50");
    expect(formatAudWhole(4_500_050)).toBe("$45,001");
  });
});

describe("date fields from forms", () => {
  it("reads YYYY-MM-DD, treats blank as none, and refuses dates that do not exist", () => {
    expect(parseDateOnly("2027-02-28")).toEqual(new Date("2027-02-28T00:00:00Z"));
    expect(parseDateOnly("")).toBeNull();
    for (const bad of ["2027-02-31", "2027-13-01", "28/02/2027", "2027-2-8"]) expect(parseDateOnly(bad)).toBe("bad");
  });
});
