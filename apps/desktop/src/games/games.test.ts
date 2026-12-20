/// <reference types="vite/client" />
import { describe, expect, it } from "vitest";
import controls from "../../src-tauri/src/accounts/controls.rs?raw";
import { seeded } from "./random";
import { carve, shortest } from "./puzzles";
import { findGames, games } from "./registry";
import type { Challenge } from "./types";

const seeds = Array.from({ length: 40 }, (_, i) => i * 7919 + 1);

/** Everything that must be true for a child to be able to finish a challenge. */
function problems(c: Challenge): string[] {
  const found: string[] = [];
  const check = (ok: boolean, what: string) => ok || found.push(what);
  const unique = (list: unknown[]) => new Set(list).size === list.length;
  check(/^[a-z0-9-]{1,40}$/.test(c.topic), "topic");
  check(!!c.prompt && !!c.hint && !!c.explanation, "missing text");
  check(![c.prompt, c.explanation].some((t) => /undefined|NaN|\[object/.test(t)), "broken text");
  switch (c.kind) {
    case "choose":
      check(c.options.length >= 2 && c.options.length <= 4, `option count ${c.options.length}`);
      check(unique(c.options), `repeated option ${c.options}`);
      check(c.answer >= 0 && c.answer < c.options.length, "answer");
      check(c.options.every((o) => o !== "" && !/undefined|NaN/.test(o)), "bad option");
      break;
    case "order":
      check(c.items.length >= 3 && c.items.length <= 14, `item count ${c.items.length}`);
      check([...c.items].sort().join() === [...c.shuffled].sort().join(), "shuffle lost items");
      break;
    case "match":
      check(c.left.length >= 3 && c.left.length <= 4, `pair count ${c.left.length}`);
      check(unique(c.left) && unique(c.right), `ambiguous match ${c.left} / ${c.right}`);
      check(c.answer.every((i) => i >= 0) && unique(c.answer), "match answers");
      break;
    case "sort":
      check(c.items.length >= 4 && c.items.length <= 8, `sort size ${c.items.length}`);
      check(c.items.every((i) => i.bin >= 0 && i.bin < c.bins.length), "bin");
      check(c.bins.every((_, b) => c.items.filter((i) => i.bin === b).length <= 4), "bin overflow");
      break;
    case "memory":
      check([...new Set(c.cards)].every((f) => c.cards.filter((x) => x === f).length === 2), "pairs");
      check(c.cards.length <= 20, "too many cards");
      break;
    case "maze":
    case "robot":
      check((shortest(c.grid) ?? 0) >= 2, "unsolvable");
      if (c.kind === "robot") check((shortest(c.grid) ?? 99) <= c.maxSteps, "not enough steps");
      break;
  }
  return found;
}

describe("the catalogue", () => {
  it("has 18 games, three in each of six categories", () => {
    expect(games).toHaveLength(18);
    const categories = games.map((g) => g.category);
    expect(new Set(categories).size).toBe(6);
    for (const category of new Set(categories)) expect(categories.filter((c) => c === category)).toHaveLength(3);
  });

  it("offers each age band a choice, and respects parent switches and filters", () => {
    expect(findGames("explorer", null, "").length).toBeGreaterThanOrEqual(12);
    expect(findGames("builder", null, "")).toHaveLength(18);
    expect(findGames("innovator", null, "").map((g) => g.id)).not.toContain("number-quest");
    expect(findGames("builder", null, "", ["maze-adventure"]).map((g) => g.id)).not.toContain("maze-adventure");
    expect(findGames("builder", "Coding and Technology", "robot").map((g) => g.id)).toEqual(["code-robot"]);
  });

  const cases = games.flatMap((game) => game.ageGroups.map((band) => [game.id, band, game] as const));

  it.each(cases)("%s builds valid, repeatable rounds for %s", (_, band, game) => {
    for (const level of [1, 2, 3, 4, 5]) {
      for (const seed of seeds) {
        const make = () => game.make({ band, level, focus: [], random: seeded(seed) });
        const round = make();
        const expected = game.id === "creative-studio" ? 1 : game.category === "Brain Training and Logic" && game.id !== "logic-master" || game.id === "code-robot" ? 3 : 5;
        expect(round, `level ${level} seed ${seed}`).toHaveLength(expected);
        expect(round.flatMap(problems), `level ${level} seed ${seed}`).toEqual([]);
        expect(make()).toEqual(round);
      }
    }
  });

  it("uses varied interactions, not only quizzes", () => {
    const kinds = new Set(
      cases.flatMap(([, band, game]) => seeds.slice(0, 5).flatMap((s) => game.make({ band, level: 3, focus: [], random: seeded(s) }))).map((c) => c.kind),
    );
    expect([...kinds].sort()).toEqual(["choose", "match", "maze", "memory", "order", "paint", "robot", "sort"]);
  });

  it("gets harder with level", () => {
    const size = (level: number) => {
      const maze = games.find((g) => g.id === "maze-adventure")!.make({ band: "builder", level, focus: [], random: seeded(1) })[0];
      return maze.kind === "maze" ? maze.grid.length * maze.grid[0].length : 0;
    };
    expect(size(5)).toBeGreaterThan(size(1));
    expect(carve(seeded(3), 7, 5)).toHaveLength(5);
  });
});

describe("the Rust core", () => {
  it("knows the category of every game, for parental restrictions", () => {
    const known = [...controls.matchAll(/\("([a-z-]+)", "([A-Z][A-Za-z ]+)"\),/g)].map((m) => `${m[1]}:${m[2]}`);
    expect(known.sort()).toEqual(games.map((g) => `${g.id}:${g.category}`).sort());
  });
});
