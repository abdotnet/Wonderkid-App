import { describe, expect, it } from "vitest";
import type { Question } from "../content/types";
import { seeded } from "./random";
import { findGames } from "./registry";

const bank: Question[] = ["maths", "english", "science", "general"].flatMap((topic) =>
  Array.from({ length: 10 }, (_, i) => ({
    tier: 1 + (i % 3), topic, question: `bank ${topic} ${i}`, answer: "yes", wrong: ["no", "maybe"], hint: "h", why: "w",
  })),
);
const play = (id: string, questions?: Question[]) =>
  findGames("builder", null, "")
    .find((g) => g.id === id)!
    .make({ band: "builder", level: 1, focus: [], random: seeded(7), bank: questions });
const fromBank = (id: string) => play(id, bank).filter((c) => c.prompt.startsWith("bank "));

describe("curriculum question bank", () => {
  it("mixes every subject into the quiz", () => {
    expect(new Set(fromBank("quiz-champion").map((c) => c.topic)).size).toBeGreaterThan(2);
    expect(fromBank("quiz-champion")).toHaveLength(5);
  });

  it("keeps a few of each maths and science game's own puzzles", () => {
    for (const id of ["number-quest", "math-master", "science-explorer"]) {
      expect(play(id, bank)).toHaveLength(play(id).length);
      expect(fromBank(id).length).toBeGreaterThan(0);
    }
  });

  it("works without a bank", () => {
    expect(play("quiz-champion", [])).toEqual(play("quiz-champion"));
    expect(play("math-master")).toHaveLength(5);
  });
});
