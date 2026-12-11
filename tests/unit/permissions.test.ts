import { describe, expect, it } from "vitest";
import { can, ROLES, ROLE_LABELS } from "@/modules/auth/permissions";

describe("role permissions", () => {
  it("director can manage settings", () => {
    expect(can("DIRECTOR", "settings.manage")).toBe(true);
  });

  it("sales cannot manage settings", () => {
    expect(can("SALES", "settings.manage")).toBe(false);
  });

  it("only the director can manage settings", () => {
    expect(ROLES.filter((r) => can(r, "settings.manage"))).toEqual(["DIRECTOR"]);
  });

  it("every role from the brief has a label", () => {
    expect(ROLES).toHaveLength(8);
    for (const role of ROLES) expect(ROLE_LABELS[role]).toBeTruthy();
  });
});
