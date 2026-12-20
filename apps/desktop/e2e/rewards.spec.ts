import { expect, test } from "@playwright/test";
import { account, childFor, stubBackend } from "./stub";

test("achievements stay usable with the network off", async ({ page, context }) => {
  const child = { ...childFor("builder"), points: 130, balance: 90 };
  await stubBackend(page, {
    bootstrap: { hasAccounts: true, account, hasPin: true },
    list_profiles: [child.profile],
    select_profile: child,
    rewards: {
      balance: 90,
      badges: [
        { id: "first-game", earned: true, current: 1, target: 1 },
        { id: "treasure-hunter", earned: false, current: 130, target: 500 },
      ],
      shop: ["penguin", "tiger", "koala", "unicorn", "dragon", "silver", "gold", "rainbow"].map((id, i) => ({
        id,
        kind: i < 5 ? "avatar" : "frame",
        price: 40 + i * 20,
        owned: id === "penguin" || id === "rainbow",
      })),
      rewards: [{ id: "r", title: "Choose the bedtime story", cost: 80 }],
      claims: [],
    },
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await context.setOffline(true);

  await expect(page.getByText("All games still work.")).toBeVisible();
  await page.getByRole("button", { name: "Mia" }).click();
  await page.getByRole("button", { name: "Achievements" }).click();
  await expect(page.getByText("Earn 500 points (130 of 500)")).toBeVisible();
  await expect(page.getByRole("button", { name: "Ask for Choose the bedtime story" })).toBeEnabled();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/achievements.png`, fullPage: true });
  expect(errors).toEqual([]);
});
