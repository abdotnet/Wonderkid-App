// Procedural challenges for Mathematics World and patterns.
import { choose, match, near, order, ROUND, withBank } from "./build";
import { int, pick, sample, shuffle } from "./random";
import type { Challenge, Context } from "./types";

const times = (n: number, make: (i: number) => Challenge) => Array.from({ length: n }, (_, i) => make(i));
const things = ["🍎", "⭐", "🐟", "🎈", "🌸", "🚗"];

export const numberQuest = (c: Context) => withBank(c, () => numberPuzzles(c));

function numberPuzzles(c: Context): Challenge[] {
  const { random, level, band } = c;
  const top = band === "explorer" ? Math.min(20, 4 + level * 4) : [50, 100, 200, 500, 1000][level - 1];
  return times(ROUND, (i) => {
    if (i % 3 === 0 && band === "explorer") {
      const n = int(random, 1, Math.min(top, 20));
      const thing = pick(random, things);
      return choose(random, "counting", "How many can you count?", n, near(random, n, 3, 3),
        "Touch each one as you count.", `There are ${n}.`, { visual: Array(n).fill(thing).join(" ") });
    }
    if (i % 3 === 1) {
      const step = band === "explorer" ? 1 : pick(random, [2, 5, 10].slice(0, Math.min(3, level)));
      const start = int(random, 0, Math.max(1, top - step * 5));
      const run = [0, 1, 2, 3, 4].map((k) => start + k * step);
      const gap = int(random, 1, 3);
      const answer = run[gap];
      return choose(random, "counting", `What is missing?  ${run.map((v, k) => (k === gap ? "?" : v)).join(", ")}`,
        answer, near(random, answer, 3, step + 2), `Count on in ${step}s.`, `Counting in ${step}s gives ${answer}.`);
    }
    const count = Math.min(6, 3 + Math.floor(level / 2));
    const numbers = new Set<number>();
    while (numbers.size < count) numbers.add(int(random, 1, Math.max(top, count + 1)));
    const sorted = [...numbers].sort((a, b) => a - b).map(String);
    return order(random, "ordering", "Tap the numbers from smallest to biggest", sorted,
      "Find the smallest one first.", `In order: ${sorted.join(", ")}.`);
  });
}

export const mathMaster = (c: Context) => withBank(c, () => mathPuzzles(c));

function mathPuzzles(c: Context): Challenge[] {
  const { random, level, band } = c;
  const hard = band === "innovator";
  const arithmetic = (): Challenge => {
    const op = pick(random, level < 2 && !hard ? ["+", "−"] : ["+", "−", "×", "÷"]);
    const size = (hard ? 20 : 10) * level;
    let a = int(random, 2, size);
    let b = int(random, 2, size);
    if (op === "×") [a, b] = [int(random, 2, hard ? 12 : 3 + level), int(random, 2, hard ? 12 : 10)];
    if (op === "÷") {
      b = int(random, 2, hard ? 12 : 5);
      a = b * int(random, 2, hard ? 12 : 3 + level);
    }
    if (op === "−" && b > a) [a, b] = [b, a];
    const answer = op === "+" ? a + b : op === "−" ? a - b : op === "×" ? a * b : a / b;
    const hints: Record<string, string> = {
      "+": "Add the tens first, then the ones.",
      "−": "Count up from the smaller number.",
      "×": `Think of ${b} groups of ${a}.`,
      "÷": `How many ${b}s make ${a}?`,
    };
    return choose(random, "arithmetic", `${a} ${op} ${b} = ?`, answer, near(random, answer, 3, 6), hints[op],
      `${a} ${op} ${b} = ${answer}.`);
  };
  const fraction = (): Challenge => {
    const parts = pick(random, [2, 3, 4, 5].slice(0, 1 + Math.min(3, level)));
    const share = int(random, 2, 3 + level * 2);
    const top = hard ? int(random, 1, parts - 1) : 1;
    const whole = parts * share;
    const answer = top * share;
    return choose(random, "fractions", `What is ${top}/${parts} of ${whole}?`, answer, near(random, answer, 3, 4),
      `First split ${whole} into ${parts} equal parts.`, `${whole} ÷ ${parts} = ${share}, then × ${top} = ${answer}.`);
  };
  const percentage = (): Challenge => {
    const percent = pick(random, [10, 20, 25, 50, 75].slice(0, 1 + level));
    const whole = 20 * int(random, 1, 5 * level);
    const answer = (whole * percent) / 100;
    return choose(random, "percentages", `What is ${percent}% of ${whole}?`, answer, near(random, answer, 3, 8),
      "Per cent means out of 100.", `${percent}% of ${whole} is ${answer}.`);
  };
  const matching = (): Challenge => {
    const answers = sample(random, Array.from({ length: 20 }, (_, i) => i + 4), 4);
    const pairs = answers.map((n): [string, string] => {
      const a = int(random, 1, n - 1);
      return [`${a} + ${n - a}`, String(n)];
    });
    return match(random, "arithmetic", "Match each sum to its answer", pairs,
      "Solve the sums one at a time.", pairs.map(([s, n]) => `${s} = ${n}`).join(", "));
  };
  const makers = [arithmetic, fraction, arithmetic, matching, hard ? percentage : arithmetic];
  return shuffle(random, makers).map((make) => make());
}

export function algebra(c: Context): Challenge[] {
  const { random, level, band } = c;
  const hard = band === "innovator";
  return times(ROUND, (i) => {
    const x = int(random, 1, 5 + level * (hard ? 3 : 2));
    const a = int(random, 2, hard ? 9 : 5);
    const b = int(random, 1, 5 + level * 3);
    if (i % 3 === 2) {
      const run = [0, 1, 2, 3].map((n) => a * n + b);
      const next = a * 4 + b;
      return choose(random, "algebra", `Find the rule. What comes next?  ${run.join(", ")}, ?`, next,
        near(random, next, 3, a + 2), "How much does it grow each time?", `It grows by ${a}, so next is ${next}.`);
    }
    if (hard && level >= 2) {
      const total = a * x + b;
      return choose(random, "algebra", `Solve for x:  ${a}x + ${b} = ${total}`, x, near(random, x, 3, 4),
        `Take ${b} from both sides first.`, `${a}x = ${total - b}, so x = ${x}.`);
    }
    return choose(random, "algebra", `What number goes in the box?  □ + ${b} = ${x + b}`, x, near(random, x, 3, 4),
      "Do the opposite: subtract.", `${x + b} − ${b} = ${x}.`);
  });
}

export function patterns(c: Context): Challenge[] {
  const { random, level, band } = c;
  return times(ROUND, (i) => {
    if (band === "explorer" || i % 2 === 0) {
      const colours = band === "explorer" && i % 2 === 0;
      const set = colours ? ["🔴", "🔵", "🟢", "🟡", "🟣", "🟠"] : ["🔺", "🟦", "⭐", "❤️", "🌙", "⚪"];
      const size = level <= 2 ? 2 : 3;
      const unit = sample(random, set, size);
      // Harder levels repeat the first symbol inside the unit, such as AAB.
      if (level >= 4) unit.splice(1, 0, unit[0]);
      const length = unit.length * 2 + int(random, 1, unit.length - 1);
      const shown = Array.from({ length }, (_, k) => unit[k % unit.length]);
      const answer = unit[length % unit.length];
      const wrong = sample(random, set.filter((s) => s !== answer), 2);
      return choose(random, colours ? "colours" : "shapes", "What comes next?", answer, wrong,
        "Say the pattern out loud.", "The pattern repeats from the start.", { visual: `${shown.join(" ")} ❓` });
    }
    const start = int(random, 1, 9);
    const step = int(random, 2, 2 + level);
    const rule = level >= 4 ? "square" : level === 3 ? "double" : "add";
    const at = (n: number) =>
      rule === "add" ? start + step * n : rule === "double" ? start * 2 ** n : (n + step) ** 2;
    const answer = at(4);
    const why = rule === "add" ? `Add ${step} each time.` : rule === "double" ? "Double each time." : "These are square numbers.";
    return choose(random, "patterns", `What comes next?  ${[0, 1, 2, 3].map(at).join(", ")}, ?`, answer,
      near(random, answer, 3, step + 3), "Look at how each number changes.", why);
  });
}
