import { db } from "@/lib/db";
import { checkTwoFactorCode } from "./two-factor";

// Wrong two-factor codes: after MAX_CODE_TRIES in a row the login is locked for
// CODE_LOCK_MINUTES, so a stolen password cannot be used to guess the code.
export const MAX_CODE_TRIES = 5;
export const CODE_LOCK_MINUTES = 15;

const WRONG = "That code is not right. Check the time on your phone and try again.";

export type CodeResult = { ok: true } | { ok: false; error: string };

/**
 * Checks a two-factor code for a user who has passed the password step. Returns null if
 * the user cannot log in at all. The user's row is locked while the code is checked and
 * counted, so guesses sent at the same time are tried one by one and stop at the limit.
 */
export async function verifyCodeWithLockout(userId: string, code: string, now = new Date()): Promise<CodeResult | null> {
  const token = code.replace(/\s/g, "");
  // Not a code at all (blank, a typo with letters): cannot be a guess, so it is not counted.
  const wellFormed = /^\d{6}$/.test(token);
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    const user = await tx.user.findUnique({ where: { id: userId } });
    if (!user || !user.active || !user.totpSecret) return null;
    if (user.lockedUntil && user.lockedUntil > now) {
      const mins = Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 60_000);
      return { ok: false, error: `Too many wrong codes. Try again in ${mins} minute${mins === 1 ? "" : "s"}.` };
    }
    if (!wellFormed) return { ok: false, error: WRONG };
    if (await checkTwoFactorCode(user.totpSecret, token)) {
      if (!user.totpEnabled || user.failedCodes || user.lockedUntil) {
        await tx.user.update({ where: { id: user.id }, data: { totpEnabled: true, failedCodes: 0, lockedUntil: null } });
      }
      return { ok: true };
    }
    if (user.failedCodes + 1 >= MAX_CODE_TRIES) {
      await tx.user.update({
        where: { id: user.id },
        data: { failedCodes: 0, lockedUntil: new Date(now.getTime() + CODE_LOCK_MINUTES * 60_000) },
      });
      return { ok: false, error: `Too many wrong codes. Log in is locked for ${CODE_LOCK_MINUTES} minutes.` };
    }
    await tx.user.update({ where: { id: user.id }, data: { failedCodes: user.failedCodes + 1 } });
    return { ok: false, error: WRONG };
  });
}
