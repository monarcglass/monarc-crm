import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { generate } from "otplib";
import { db } from "@/lib/db";
import { checkTwoFactorCode, newTwoFactorSecret } from "@/modules/auth/two-factor";
import { CODE_LOCK_MINUTES, MAX_CODE_TRIES, verifyCodeWithLockout } from "@/modules/auth/code-lockout";
import { createTestUser, resetDatabase } from "../helpers/db";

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

describe("wrong two-factor codes lock the login", () => {
  let userId: string, secret: string;
  const state = () => db.user.findUniqueOrThrow({ where: { id: userId } });
  // A code that is certainly wrong: not one of the three the server accepts right now.
  const wrongCode = async () => {
    for (const c of ["000000", "111111", "222222", "333333"]) if (!(await checkTwoFactorCode(secret, c))) return c;
    throw new Error("no wrong code found");
  };

  beforeEach(async () => {
    await resetDatabase(db);
    const made = await createTestUser(db, { email: "d@x.au", name: "Dana", role: "DIRECTOR", password: "password-12345" });
    userId = made.user.id;
    secret = made.totpSecret;
  });
  afterAll(() => db.$disconnect());

  it(`locks for ${CODE_LOCK_MINUTES} minutes after ${MAX_CODE_TRIES} wrong codes, then refuses even the right one`, async () => {
    const wrong = await wrongCode();
    for (let i = 1; i < MAX_CODE_TRIES; i++) {
      expect(await verifyCodeWithLockout(userId, wrong)).toMatchObject({ ok: false, error: expect.stringContaining("not right") });
      expect((await state()).failedCodes).toBe(i);
    }
    expect(await verifyCodeWithLockout(userId, wrong)).toMatchObject({ ok: false, error: expect.stringContaining("locked for") });
    expect(await verifyCodeWithLockout(userId, await generate({ secret }))).toMatchObject({
      ok: false, error: expect.stringContaining("Too many wrong codes. Try again in"),
    });

    // Once the lock has passed, the right code works and clears it.
    const later = new Date(Date.now() + CODE_LOCK_MINUTES * 60_000 + 1000);
    expect(await verifyCodeWithLockout(userId, await generate({ secret }), later)).toEqual({ ok: true });
    expect(await state()).toMatchObject({ failedCodes: 0, lockedUntil: null });
  });

  it("guesses sent all at once are tried one by one and stop at the limit", async () => {
    const wrong = await wrongCode();
    const results = await Promise.all(Array.from({ length: 30 }, () => verifyCodeWithLockout(userId, wrong)));
    const errors = results.map((r) => (r && !r.ok ? r.error : "?"));
    expect(errors.filter((e) => e.includes("not right"))).toHaveLength(MAX_CODE_TRIES - 1);
    expect(errors.filter((e) => e.includes("locked for"))).toHaveLength(1);
    // Every other guess met the lock and was never checked.
    expect(errors.filter((e) => e.includes("Try again in"))).toHaveLength(30 - MAX_CODE_TRIES);
    expect((await state()).lockedUntil).not.toBeNull();
  });

  it("a right code clears earlier wrong ones, so only wrong codes in a row count", async () => {
    const wrong = await wrongCode();
    await verifyCodeWithLockout(userId, wrong);
    await verifyCodeWithLockout(userId, wrong);
    expect((await state()).failedCodes).toBe(2);
    expect(await verifyCodeWithLockout(userId, await generate({ secret }))).toEqual({ ok: true });
    expect((await state()).failedCodes).toBe(0);
  });

  it("something that is not a 6-digit code is refused without counting as a guess", async () => {
    for (const notACode of ["", "12345", "abcdef", "1234567"]) {
      expect(await verifyCodeWithLockout(userId, notACode)).toMatchObject({ ok: false });
    }
    expect((await state()).failedCodes).toBe(0);
  });

  it("a user who is switched off or unknown cannot get in", async () => {
    await db.user.update({ where: { id: userId }, data: { active: false } });
    expect(await verifyCodeWithLockout(userId, await generate({ secret }))).toBeNull();
    expect(await verifyCodeWithLockout("no-such-user", "123456")).toBeNull();
  });
});
