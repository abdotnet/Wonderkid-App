import { expect, test } from "@playwright/test";
import { account, childFor, stubBackend } from "./stub";

test("a game can be played from the keyboard", async ({ page }) => {
  const child = childFor("builder");
  await stubBackend(page, {
    bootstrap: { hasAccounts: true, account, hasPin: true },
    list_profiles: [child.profile],
    select_profile: child,
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Mia" }).click();
  await page.getByRole("button", { name: "All games" }).click();
  await page.getByRole("button", { name: /Quiz Champion/ }).click();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.locator("canvas")).toBeVisible();
  await page.waitForTimeout(800);

  const next = page.getByRole("button", { name: "Next" });
  await page.getByRole("application").focus();
  for (let i = 0; i < 4 && !(await next.isVisible()); i++) {
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(700);
  }
  await expect(next).toBeVisible();
});

test("parent controls and the break screen", async ({ page }) => {
  const child = childFor("explorer");
  await stubBackend(page, {
    bootstrap: { hasAccounts: true, account, hasPin: true },
    list_profiles: [child.profile],
    select_profile: child,
    play_tick: { usedSeconds: 1800, remainingSeconds: 0 },
    learning_report: {
      topics: [], weeks: [], disabled: [], disabledCategories: [], games: [], days: [],
      settings: { dailyMinutes: 30, maxLevel: 3, sound: 70, music: 20 },
    },
    sharing: false,
  });
  const shot = async (name: string) => {
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true });
  };
  await page.goto("/");
  await page.getByRole("button", { name: "Mia" }).click();
  await expect(page.getByRole("dialog", { name: "Time for a break" })).toBeVisible();
  await page.getByRole("button", { name: "Grown-ups" }).click();
  await page.getByLabel(/PIN/).fill("1234");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Controls for Mia" })).toBeVisible();
  await shot("parent");
  await page.getByRole("button", { name: "Controls for Mia" }).click();
  await expect(page.getByLabel(/Minutes allowed/)).toHaveValue("30");
  await shot("controls");
});
