// Games built from the curated dataset in ../content.
import { compounds, soundWords, stories, words } from "../content/language";
import { animals, lifeCycles, planets, science, scienceSorting, space, spaceSequences } from "../content/science";
import { bugs, logic, paintPrompts, programs } from "../content/thinking";
import { countries, geographySequences, quiz } from "../content/world";
import { choose, fromQuestion, fromSequence, fromSorting, match, mix, order, ROUND, select, targetTier } from "./build";
import { sample, shuffle } from "./random";
import type { Challenge, Context } from "./types";

const times = (n: number, make: (i: number) => Challenge) => Array.from({ length: n }, (_, i) => make.bind(null, i));

export function wordBuilder(c: Context): Challenge[] {
  const pool = words[c.band].map(([tier, word, clue]) => ({ tier, word, clue }));
  return select(c, pool, ROUND).map(({ word, clue }) =>
    order(c.random, "spelling", `Build the word: ${clue}`, [...word],
      `It starts with ${word[0]} and has ${word.length} letters.`, `The word is ${word}: ${[...word].join(" · ")}.`),
  );
}

export function phonics(c: Context): Challenge[] {
  const one = soundWords.filter(([, , , , n]) => n === 1);
  const families = [...new Set(one.map((w) => w[3]))];
  const firstSound = () => {
    const [picture, word, sound] = sample(c.random, soundWords, 1)[0];
    const wrong = sample(c.random, [...new Set(soundWords.map((w) => w[2]))].filter((s) => s !== sound), 2);
    return choose(c.random, "sounds", `Which sound does "${word}" start with?`, sound, wrong,
      `Say "${word}" slowly.`, `"${word}" starts with "${sound}".`, { visual: picture });
  };
  const rhymes = () => {
    const chosen = sample(c.random, families, c.level <= 2 ? 3 : 4);
    const pairs = chosen.map((family) => {
      const [a, b] = sample(c.random, one.filter((w) => w[3] === family), 2);
      return [`${a[0]} ${a[1]}`, `${b[0]} ${b[1]}`] as [string, string];
    });
    return match(c.random, "rhymes", "Match the words that rhyme", pairs,
      "Listen to the ends of the words.", pairs.map((p) => p.join(" and ")).join(", "));
  };
  const syllables = () => {
    const [picture, word, , , count] = sample(c.random, soundWords.filter((w) => w[4] <= Math.max(2, c.level)), 1)[0];
    return choose(c.random, "syllables", `How many beats are in "${word}"?`, count, [1, 2, 3, 4].filter((n) => n !== count),
      "Clap once for each beat.", `"${word}" has ${count}.`, { visual: picture });
  };
  const compound = () => {
    // One pair per ending, or two tiles would read the same (cupcake, pancake).
    const chosen = [...new Map(shuffle(c.random, compounds).map((p) => [p[1], p])).values()].slice(0, 4);
    return match(c.random, "spelling", "Join two words to make a new one", chosen,
      "Say the two parts together.", chosen.map(([a, b]) => a + b).join(", "));
  };
  const third = c.band === "builder" ? compound : firstSound;
  return shuffle(c.random, [firstSound, rhymes, syllables, third, c.band === "builder" ? syllables : firstSound]).map((f) => f());
}

export function story(c: Context): Challenge[] {
  const chosen = select(c, stories[c.band], 3);
  return chosen.flatMap((s) => s.questions.map((q) => fromQuestion(c, q, s.text))).slice(0, ROUND);
}

export function scienceExplorer(c: Context): Challenge[] {
  return mix(
    c,
    select(c, c.bank?.length ? c.bank : science[c.band], ROUND).map((q) => () => fromQuestion(c, q)),
    select(c, scienceSorting[c.band], 2).map((s) => () => fromSorting(c, s)),
    select(c, lifeCycles[c.band].filter((s) => s.topic === "science"), 1).map((s) => () => fromSequence(c, s)),
  );
}

export function animalKingdom(c: Context): Challenge[] {
  const count = c.level <= 2 ? 3 : 4;
  const distinctBy = (column: 2 | 3 | 4 | 5) => {
    const seen = new Set<string>();
    return shuffle(c.random, animals).filter((a) => !seen.has(a[column]) && seen.add(a[column]));
  };
  const young = () => {
    const pairs = sample(c.random, distinctBy(5), count).map((a) => [`${a[0]} ${a[1]}`, a[5]] as [string, string]);
    return match(c.random, "animals", "Match each animal to its baby", pairs,
      "Start with the ones you know.", pairs.map((p) => p.join(" → ")).join(", "));
  };
  const homes = () => {
    const [picture, name, , , home] = sample(c.random, animals, 1)[0];
    const wrong = sample(c.random, [...new Set(animals.map((a) => a[4]))].filter((h) => h !== home), 2);
    return choose(c.random, "animals", `Where does this ${name.toLowerCase()} usually live?`, home, wrong,
      "Picture it in a book or film.", `Home: ${home}.`, { visual: picture });
  };
  const groups = (): Challenge => {
    const diet = c.band === "builder" && c.level <= 2;
    const column = diet ? 3 : 2;
    const bins = diet ? ["Herbivore", "Carnivore"] : sample(c.random, ["Mammal", "Bird", "Reptile", "Fish", "Insect"], c.level <= 2 ? 2 : 3);
    const items = bins.flatMap((bin, i) =>
      sample(c.random, animals.filter((a) => a[column] === bin), 2).map((a) => ({ label: `${a[0]} ${a[1]}`, bin: i })),
    );
    return {
      kind: "sort",
      topic: "animals",
      prompt: diet ? "Who eats plants and who eats meat?" : "Sort the animals into groups",
      bins,
      items: shuffle(c.random, items),
      hint: diet ? "Herbivores eat plants." : "Think about fur, feathers, scales and legs.",
      explanation: items.map((i) => `${i.label}: ${bins[i.bin]}`).join(", "),
    };
  };
  const cycles = select(c, lifeCycles[c.band].filter((s) => s.topic === "animals"), 1).map((s) => () => fromSequence(c, s));
  const sorting = c.band === "explorer" ? [] : [groups, groups];
  return mix(c, [young, young], [homes, homes], sorting, cycles);
}

export function spaceMission(c: Context): Challenge[] {
  const outwards = () => {
    const chosen = sample(c.random, planets.map((_, i) => i), c.level <= 2 ? 3 : 4).sort((a, b) => a - b).map((i) => planets[i]);
    return order(c.random, "space", "Order these planets from the Sun outwards", chosen,
      "Mercury, Venus, Earth, Mars, Jupiter...", `From the Sun: ${planets.join(", ")}.`);
  };
  return mix(
    c,
    select(c, space[c.band], ROUND).map((q) => () => fromQuestion(c, q)),
    select(c, spaceSequences[c.band], 2).map((s) => () => fromSequence(c, s)),
    c.level >= 2 ? [outwards] : [],
  );
}

export function logicMaster(c: Context): Challenge[] {
  const lineUp = () => {
    const names = sample(c.random, ["Ada", "Bayo", "Chi", "Dami", "Efe", "Femi"], c.level <= 2 ? 3 : 4);
    const clues = names.slice(1).map((name, i) => `${names[i]} is taller than ${name}.`);
    return {
      ...order(c.random, "deduction", "Line them up, tallest first", names,
        "Find who is taller than everyone else.", `Tallest to shortest: ${names.join(", ")}.`),
      // Clues are shown in a scrambled order, so they have to be combined.
      prompt: `${shuffle(c.random, clues).join(" ")} Line them up, tallest first.`,
    };
  };
  return mix(c, select(c, logic[c.band], ROUND).map((q) => () => fromQuestion(c, q)), [lineUp, lineUp]);
}

export function debugging(c: Context): Challenge[] {
  const spot = select(c, bugs[c.band], ROUND).map((q) => () => {
    const lines = [q.answer, ...q.wrong].sort((a, b) => parseInt(a) - parseInt(b));
    return {
      kind: "choose" as const,
      topic: q.topic,
      prompt: q.question,
      options: lines,
      answer: lines.indexOf(q.answer),
      hint: q.hint,
      explanation: q.why,
    };
  });
  return mix(c, spot, select(c, programs[c.band], 2).map((s) => () => fromSequence(c, s)));
}

export function worldExplorer(c: Context): Challenge[] {
  const pool = countries.map(([country, capital, continent, tier]) => ({ country, capital, continent, tier }));
  const target = targetTier(c.level);
  const near = pool.filter((p) => Math.abs(p.tier - target) <= 1);
  const capitals = () => {
    const chosen = sample(c.random, near, c.level <= 2 ? 3 : 4).map((p) => [p.country, p.capital] as [string, string]);
    return match(c.random, "geography", "Match each country to its capital city", chosen,
      "Start with the ones you know.", chosen.map((p) => p.join(": ")).join(", "));
  };
  const continent = () => {
    const [{ country, continent }] = sample(c.random, near, 1);
    const wrong = sample(c.random, [...new Set(pool.map((p) => p.continent))].filter((x) => x !== continent), 3);
    return choose(c.random, "geography", `Which continent is ${country} in?`, continent, wrong,
      "Picture a world map.", `${country} is in ${continent}.`);
  };
  const sequences = geographySequences[c.band].map((s) => () => fromSequence(c, s));
  return mix(c, times(2, capitals), times(3, continent), sequences);
}

export function quizChampion(c: Context): Challenge[] {
  if (!c.bank?.length) return select(c, quiz[c.band], ROUND).map((q) => fromQuestion(c, q));
  // Take turns between subjects, or maths (the biggest) would crowd out the rest.
  const subjects = shuffle(c.random, [...new Set(c.bank.map((q) => q.topic))]);
  const share = Math.ceil(ROUND / subjects.length);
  const chosen = subjects.flatMap((s) => select(c, c.bank!.filter((q) => q.topic === s), share));
  return chosen.slice(0, ROUND).map((q) => fromQuestion(c, q));
}

export function creativeStudio(c: Context): Challenge[] {
  const [prompt] = select(c, paintPrompts[c.band].map(([tier, text]) => ({ tier, text })), 1);
  return [
    {
      kind: "paint",
      topic: "creativity",
      prompt: prompt.text,
      stamps: ["⭐", "🌸", "🌳", "🏠", "🐶", "☀️", "❤️", "🚗"],
      hint: "There is no wrong way to make art. Try a stamp!",
      explanation: "Lovely work.",
    },
  ];
}
