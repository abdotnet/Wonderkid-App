import type { Page } from "@playwright/test";
import type { AgeGroup, Child } from "../src/lib/api";

// Runs the UI in a real browser with the Rust commands stubbed. The Rust side is covered by cargo test.
export async function stubBackend(page: Page, replies: Record<string, unknown>) {
  await page.addInitScript((initial) => {
    const calls: [string, unknown][] = [];
    const invoke = async (command: string, args: unknown) => {
      calls.push([command, args]);
      return initial[command] ?? null;
    };
    Object.assign(window, { calls, __TAURI_INTERNALS__: { invoke } });
  }, replies);
}

export const account = { id: "1", name: "Ada", email: "ada@example.com" };

export const childFor = (band: AgeGroup, resumable: string[] = []): Child => ({
  profile: { id: "m", nickname: "Mia", age: { explorer: 5, builder: 8, innovator: 11 }[band], avatar: "cat", ageGroup: band, ageGroupOverridden: false },
  points: 0,
  balance: 0,
  badges: [],
  resumable,
  levels: {},
  weakTopics: [],
  disabled: [],
  settings: { dailyMinutes: null, maxLevel: 5, sound: 70, music: 0 },
});
