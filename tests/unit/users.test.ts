import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { addUser, createFirstDirector, UserError } from "@/modules/users/service";
import { checkPassword } from "@/modules/auth/password";
import { resetDatabase } from "../helpers/db";

const director = { role: "DIRECTOR" as const };
const sales = { role: "SALES" as const };
const password = "temporary-pass-123";

beforeEach(() => resetDatabase(db));
afterAll(() => db.$disconnect());

describe("adding users", () => {
  it("the director can add a sales user, then a second sales user", async () => {
    await addUser(director, { name: "Sam Sales", email: "sam@example.com", role: "SALES", password });
    await addUser(director, { name: "Sue Sales", email: "sue@example.com", role: "SALES", password });
    expect(await db.user.count({ where: { role: "SALES" } })).toBe(2);
  });

  it("a sales user cannot add users", async () => {
    await expect(
      addUser(sales, { name: "X", email: "x@example.com", role: "SALES", password }),
    ).rejects.toThrow(UserError);
    expect(await db.user.count()).toBe(0);
  });

  it("stores a hashed password, never the password itself", async () => {
    const user = await addUser(director, { name: "A", email: "A@Example.com", role: "ACCOUNTS", password });
    expect(user.email).toBe("a@example.com");
    expect(user.passwordHash).not.toContain(password);
    expect(await checkPassword(password, user.passwordHash)).toBe(true);
    expect(user.totpEnabled).toBe(false);
  });

  it("rejects a duplicate email, a short password and a missing name", async () => {
    await addUser(director, { name: "A", email: "a@example.com", role: "SALES", password });
    await expect(addUser(director, { name: "B", email: "a@example.com", role: "SALES", password })).rejects.toThrow(/already exists/);
    await expect(addUser(director, { name: "B", email: "b@example.com", role: "SALES", password: "short" })).rejects.toThrow(/at least 12/);
    await expect(addUser(director, { name: " ", email: "c@example.com", role: "SALES", password })).rejects.toThrow(/name/);
  });

  it("creates the first director only once", async () => {
    await createFirstDirector({ name: "Dee", email: "dee@example.com", password });
    await expect(createFirstDirector({ name: "Dan", email: "dan@example.com", password })).rejects.toThrow(/already exists/);
  });
});
