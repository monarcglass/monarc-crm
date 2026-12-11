import type { Page } from "@playwright/test";
import { generate } from "otplib";

/** Logs in through the real login screens with password and two-factor code. */
export async function logIn(page: Page, email: string, password: string, totpSecret: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL("**/login/two-factor");
  await page.getByLabel("6-digit code").fill(await generate({ secret: totpSecret }));
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL((url) => url.pathname === "/");
}
