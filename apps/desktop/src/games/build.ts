// Helpers that turn data into challenges.
import type { Question, Sequence, Sorting } from "../content/types";
import { pick, shuffle } from "./random";
import type { Challenge, Context } from "./types";

export const ROUND = 5;

/** Level 1..5 aims at tier 1..3. */
export const targetTier = (level: number) => 1 + (level - 1) / 2;

/** Picks `count` items near the level's difficulty, putting topics to practise first. */
export function select<T extends { tier: number; topic?: string }>(c: Context, items: T[], count: number): T[] {
  const target = targetTier(c.level);
  const ranked = items
    .map((item) => ({
      item,
      rank: Math.abs(item.tier - target) + c.random() * 0.9 - (item.topic && c.focus.includes(item.topic) ? 1 : 0),
    }))
    .sort((a, b) => a.rank - b.rank);
  return shuffle(c.random, ranked.slice(0, count).map((r) => r.item));
}

/** A round that is mostly curriculum questions, with a few of the game's own puzzles. */
export function withBank(c: Context, own: () => Challenge[]): Challenge[] {
  if (!c.bank?.length) return own();
  const asked = select(c, c.bank, 3).map((q) => fromQuestion(c, q));
  return shuffle(c.random, [...asked, ...own().slice(0, ROUND - asked.length)]);
}

export function choose(
  random: () => number,
  topic: string,
  prompt: string,
  answer: string | number,
  wrong: (string | number)[],
  hint: string,
  explanation: string,
  extra: { visual?: string; passage?: string } = {},
): Challenge {
  const options = shuffle(random, [answer, ...wrong].map(String));
  return { kind: "choose", topic, prompt, options, answer: options.indexOf(String(answer)), hint, explanation, ...extra };
}

/** Numbers near the answer to use as wrong options; never negative, never the answer. */
export function near(random: () => number, answer: number, count = 3, spread = 5): number[] {
  const found = new Set<number>();
  while (found.size < count) {
    const value = answer + Math.floor(random() * (spread * 2 + 1)) - spread;
    if (value !== answer && value >= 0) found.add(value);
  }
  return [...found];
}

export function order(
  random: () => number,
  topic: string,
  prompt: string,
  items: string[],
  hint: string,
  explanation: string,
): Challenge {
  let shuffled = shuffle(random, items);
  // A puzzle that starts solved is no puzzle.
  if (shuffled.join("|") === items.join("|")) shuffled = [...shuffled.slice(1), shuffled[0]];
  return { kind: "order", topic, prompt, items, shuffled, hint, explanation };
}

export function match(
  random: () => number,
  topic: string,
  prompt: string,
  pairs: [string, string][],
  hint: string,
  explanation: string,
): Challenge {
  const right = shuffle(random, pairs.map((p) => p[1]));
  return {
    kind: "match",
    topic,
    prompt,
    left: pairs.map((p) => p[0]),
    right,
    answer: pairs.map((p) => right.indexOf(p[1])),
    hint,
    explanation,
  };
}

export const fromQuestion = (c: Context, q: Question, passage?: string): Challenge =>
  choose(c.random, q.topic, q.question, q.answer, q.wrong, q.hint, q.why, { passage });

export const fromSorting = (c: Context, s: Sorting): Challenge => ({
  kind: "sort",
  topic: s.topic,
  prompt: s.question,
  bins: s.bins,
  items: shuffle(c.random, s.items).map(([label, bin]) => ({ label, bin })),
  hint: s.hint,
  explanation: s.why,
});

export const fromSequence = (c: Context, s: Sequence): Challenge =>
  order(c.random, s.topic, s.question, s.steps, s.hint, s.why);

/** A round mixing several kinds of challenge, so play is not one long quiz. */
export function mix(c: Context, ...pools: (() => Challenge)[][]): Challenge[] {
  const queues = pools.map((pool) => [...pool]).filter((pool) => pool.length);
  const round: Challenge[] = [];
  let turn = Math.floor(c.random() * queues.length);
  while (round.length < ROUND && queues.some((q) => q.length)) {
    const queue = queues[turn++ % queues.length];
    const next = queue.shift();
    if (next) round.push(next());
  }
  return round;
}

export const some = <T>(c: Context, list: readonly T[]) => pick(c.random, list);
