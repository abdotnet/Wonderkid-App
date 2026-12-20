// Plays real rounds in Phaser by clicking the canvas. The saved game fixes the seed, so the
// test can rebuild the same challenges and work out where to click.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { find, moves, open, type Move, type Point } from "../src/games/puzzles";
import { seeded } from "../src/games/random";
import { findGames, games } from "../src/games/registry";
import type { Challenge } from "../src/games/types";
import type { AgeGroup } from "../src/lib/api";
import { account, childFor, stubBackend } from "./stub";

const shots = process.env.SHOTS;

function watch(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  return errors;
}

async function openHub(page: Page, band: AgeGroup, extra: Record<string, unknown> = {}, resumable: string[] = []) {
  const child = childFor(band, resumable);
  await stubBackend(page, {
    bootstrap: { hasAccounts: true, account, hasPin: true },
    list_profiles: [child.profile],
    select_profile: child,
    finish_game: { child, stars: 3, nextLevel: 2, newBadges: [] },
    ...extra,
  });
  await page.goto("/");
  await page.getByRole("button", { name: child.profile.nickname }).click();
  await page.getByRole("button", { name: "All games" }).click();
}

async function ready(page: Page) {
  const canvas = page.locator("canvas");
  await expect(canvas).toBeVisible();
  await page.waitForTimeout(350);
  return canvas;
}

async function tap(canvas: Locator, [x, y]: Point) {
  const box = (await canvas.boundingBox())!;
  await canvas.click({ position: { x: (x / 800) * box.width, y: (y / 480) * box.height } });
  await canvas.page().waitForTimeout(60);
}

/** Shortest route as a list of moves. */
function route(grid: string[]): Move[] {
  const queue: [Point, Move[]][] = [[find(grid, "S"), []]];
  const seen = new Set<string>();
  for (const [[x, y], path] of queue) {
    if (grid[y][x] === "G") return path;
    for (const move of Object.keys(moves) as Move[]) {
      const to: Point = [x + moves[move][0], y + moves[move][1]];
      if (open(grid, to) && !seen.has(to.join())) {
        seen.add(to.join());
        queue.push([to, [...path, move]]);
      }
    }
  }
  throw new Error("no route");
}

// These positions mirror the layout in src/games/board.ts.
async function solve(page: Page, c: Challenge) {
  const canvas = await ready(page);
  switch (c.kind) {
    case "choose": {
      const long = c.options.some((o) => o.length > 22);
      const columns = long ? 1 : 2;
      const h = long ? 62 : 90;
      const top = (c.visual ? 320 : 240) - ((Math.ceil(c.options.length / columns) - 1) * (h + 12)) / 2;
      await tap(canvas, [columns === 1 ? 400 : 210 + (c.answer % 2) * 380, top + Math.floor(c.answer / columns) * (h + 12)]);
      break;
    }
    case "order": {
      const n = c.items.length;
      const vertical = c.items.some((i) => i.length > 10);
      const w = vertical ? 370 : Math.min(130, 770 / n - 8);
      const h = vertical ? Math.min(70, 440 / n - 8) : 80;
      const used = new Set<number>();
      for (const item of c.items) {
        const i = c.shuffled.findIndex((s, index) => s === item && !used.has(index));
        used.add(i);
        await tap(canvas, vertical ? [595, 240 + (i - (n - 1) / 2) * (h + 8)] : [400 + (i - (n - 1) / 2) * (w + 8), 330]);
      }
      break;
    }
    case "match": {
      const y = (i: number) => 240 + (i - (c.left.length - 1) / 2) * 105;
      for (const [i, j] of c.answer.entries()) {
        await tap(canvas, [210, y(i)]);
        await tap(canvas, [590, y(j)]);
      }
      break;
    }
    case "sort": {
      const columns = Math.min(4, c.items.length);
      const box = (await canvas.boundingBox())!;
      const screen = (x: number, y: number) => [box.x + (x / 800) * box.width, box.y + (y / 480) * box.height] as const;
      for (const [i, item] of c.items.entries()) {
        const from: Point = [400 + ((i % columns) - (columns - 1) / 2) * 192, 50 + Math.floor(i / columns) * 82];
        const to: Point = [10 + (item.bin + 0.5) * (780 / c.bins.length), 450];
        if (i === 0) {
          // The first one by drag and drop, the rest by tapping.
          await page.mouse.move(...screen(...from));
          await page.mouse.down();
          await page.mouse.move(...screen(...to), { steps: 8 });
          await page.mouse.up();
          await page.waitForTimeout(250);
        } else {
          await tap(canvas, from);
          await tap(canvas, to);
        }
      }
      break;
    }
    case "memory": {
      const columns = c.cards.length <= 6 ? 3 : c.cards.length <= 16 ? 4 : 5;
      const rows = Math.ceil(c.cards.length / columns);
      const size = Math.min(112, 460 / rows - 10);
      const at = (i: number): Point => [
        400 + ((i % columns) - (columns - 1) / 2) * (size + 12),
        240 + (Math.floor(i / columns) - (rows - 1) / 2) * (size + 10),
      ];
      for (const face of new Set(c.cards)) {
        for (const i of c.cards.flatMap((card, i) => (card === face ? [i] : []))) await tap(canvas, at(i));
      }
      break;
    }
    case "maze":
      for (const move of route(c.grid)) {
        await page.keyboard.press(`Arrow${move[0].toUpperCase()}${move.slice(1)}`, { delay: 40 });
      }
      break;
    case "robot":
      for (const move of route(c.grid)) await tap(canvas, [530 + Object.keys(moves).indexOf(move) * 70, 250]);
      await tap(canvas, [635, 420]);
      break;
    case "paint":
      await tap(canvas, [400, 200]);
      await page.getByRole("button", { name: "Finished" }).click();
      return;
  }
  await page.getByRole("button", { name: "Next" }).click();
}

// Together these cover every kind of interaction.
const rounds: [string, AgeGroup, number][] = [
  ["math-master", "builder", 11],
  ["word-builder", "innovator", 5],
  ["phonics-fun", "builder", 3],
  ["animal-kingdom", "builder", 8],
  ["debugging-detective", "builder", 2],
  ["memory-challenge", "explorer", 4],
  ["maze-adventure", "builder", 6],
  ["code-robot", "builder", 9],
  ["creative-studio", "explorer", 1],
];

for (const [id, band, seed] of rounds) {
  test(`plays a whole ${id} round`, async ({ page }) => {
    const game = games.find((g) => g.id === id)!;
    const saved = { v: 1, level: 1, seed, focus: [], index: 0, answers: [] };
    const challenges = game.make({ band, level: 1, focus: [], random: seeded(seed) });
    const errors = watch(page);
    await openHub(page, band, { game_state: JSON.stringify(saved) }, [id]);

    await page.getByRole("button", { name: new RegExp(game.title) }).click();
    await page.getByRole("button", { name: "Keep playing" }).click();
    for (const challenge of challenges) await solve(page, challenge);

    await expect(page.getByRole("status", { name: "You earned 3 stars" })).toBeVisible();
    const answers = await page.evaluate(() => {
      const calls = (window as unknown as { calls: [string, { answers: { correct: boolean }[] }][] }).calls;
      return calls.find(([command]) => command === "finish_game")![1].answers;
    });
    expect(answers.map((a) => a.correct)).toEqual(challenges.map(() => true));
    expect(errors).toEqual([]);
  });
}

for (const band of ["explorer", "builder", "innovator"] as const) {
  test(`opens every game for ${band}s`, async ({ page }) => {
    const errors = watch(page);
    await openHub(page, band);
    for (const game of findGames(band, null, "")) {
      await page.getByRole("button", { name: new RegExp(game.title) }).click();
      await page.getByRole("button", { name: "Play", exact: true }).click();
      await ready(page);
      if (shots) await page.screenshot({ path: `${shots}/${band}-${game.id}.png`, fullPage: true });
      await page.getByRole("button", { name: "Back to games" }).click();
    }
    expect(errors).toEqual([]);
  });
}
