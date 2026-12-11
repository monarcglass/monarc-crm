import { describe, expect, it } from "vitest";
import { generate } from "otplib";
import { checkTwoFactorCode, newTwoFactorSecret } from "@/modules/auth/two-factor";

describe("two-factor codes", () => {
  it("accepts the current code and rejects a wrong one", async () => {
    const secret = newTwoFactorSecret();
    const code = await generate({ secret });
    expect(await checkTwoFactorCode(secret, code)).toBe(true);
    const wrong = code === "000000" ? "111111" : "000000";
    expect(await checkTwoFactorCode(secret, wrong)).toBe(false);
    expect(await checkTwoFactorCode(secret, "abc")).toBe(false);
  });
});
