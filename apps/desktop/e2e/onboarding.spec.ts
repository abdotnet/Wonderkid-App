import { expect, test } from "@playwright/test";
import { account, stubBackend } from "./stub";

test("first run: welcome, register, set a PIN, reach the children's screen", async ({ page }) => {
  await stubBackend(page, {
    bootstrap: { hasAccounts: false, account: null, hasPin: false },
    register: account,
    list_profiles: [],
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Create parent account" }).click();
  await page.getByLabel("Your name").fill("Ada");
  await page.getByLabel("Email").fill("ada@example.com");
  await page.getByLabel("Password", { exact: true }).fill("correct horse");
  await page.getByLabel("Confirm password", { exact: true }).fill("correct horse");
  await page.getByRole("button", { name: "Create account" }).click();

  await page.getByLabel("New PIN").fill("2468");
  await page.getByLabel("Repeat PIN").fill("2468");
  await page.getByRole("button", { name: "Save PIN" }).click();

  // Straight on to the first child, then to the children's screen.
  await page.getByLabel("Nickname").fill("Mia");
  await page.getByLabel("Age", { exact: true }).fill("6");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Who's playing?")).toBeVisible();
});
