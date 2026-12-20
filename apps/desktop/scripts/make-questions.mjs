// Builds src-tauri/seed/questions.json, the question bank that is loaded into SQLite.
// Run with: npm run questions
// The output is repeatable: the same script always writes the same file.
import { mkdirSync, writeFileSync } from "node:fs";

const curricula = ["ng", "uk", "us", "cam"];

let seed = 1;
const random = () => {
  seed = (seed * 48271) % 2147483647;
  return seed / 2147483647;
};
const int = (min, max) => min + Math.floor(random() * (max - min + 1));
const pick = (list) => list[int(0, list.length - 1)];
const shuffled = (list) => list.map((v) => [random(), v]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
/** Wrong numbers close to the right one, never below zero. */
const near = (answer, spread = 4) => {
  const out = new Set();
  while (out.size < 3) {
    const n = answer + int(-spread, spread);
    if (n !== answer && n >= 0) out.add(n);
  }
  return [...out].map(String);
};
const others = (all, answer, n = 2) => shuffled([...new Set(all)].filter((x) => x !== answer)).slice(0, n);
const q = (question, answer, wrong, hint, why) => ({ question, answer: String(answer), wrong: wrong.map(String), hint, why });

// ---------- Standards ----------
// Labels name the strand or domain each question practises. They are a guide for grown-ups,
// not a certification, and should be checked by a teacher against the current syllabus.
const std = (ng, uk, us, cam) => ({ ng, uk, us, cam });
const maths = (level, strand, usCode) =>
  std(
    `NERDC ${level.ng} Mathematics: ${strand}`,
    `England ${level.uk} Maths: ${strand}`,
    `CCSS.Math ${usCode}`,
    `Cambridge Primary Maths ${level.cam}: ${strand}`,
  );
const english = (level, strand, usCode) =>
  std(
    `NERDC ${level.ng} English Studies: ${strand}`,
    `England ${level.uk} English: ${strand}`,
    `CCSS.ELA ${usCode}`,
    `Cambridge Primary English ${level.cam}: ${strand}`,
  );
const science = (level, strand, ngss) =>
  std(
    `NERDC ${level.ng} Basic Science and Technology: ${strand}`,
    `England ${level.uk} Science: ${strand}`,
    `NGSS ${ngss}`,
    `Cambridge Primary Science ${level.cam}: ${strand}`,
  );
const L1 = { ng: "Primary 1", uk: "Year 1", cam: "Stage 1" };
const L2 = { ng: "Primary 2", uk: "Year 2", cam: "Stage 2" };
const L3 = { ng: "Primary 3", uk: "Year 3", cam: "Stage 3" };
const L4 = { ng: "Primary 4", uk: "Year 4", cam: "Stage 4" };
const L5 = { ng: "Primary 5", uk: "Year 5", cam: "Stage 5" };
const L6 = { ng: "Primary 6", uk: "Year 6", cam: "Stage 6" };

const money = { ng: "₦", uk: "£", us: "$", cam: "$" };
const names = {
  ng: ["Ada", "Bayo", "Chidi", "Dami", "Efe", "Funke", "Musa", "Zainab"],
  uk: ["Amelia", "Oliver", "Isla", "Harry", "Poppy", "Arthur"],
  us: ["Ava", "Liam", "Mia", "Noah", "Zoe", "Mason"],
  cam: ["Sara", "Omar", "Lina", "Ravi", "Mei", "Leo"],
};
const things = ["mangoes", "books", "pencils", "stickers", "marbles", "cups", "shells", "crayons"];

// ---------- Maths: [band, tier, standard, how many, generator] ----------
const mathSkills = [
  ["explorer", 1, maths(L1, "Counting", "K.CC"), 30, () => {
    const n = int(1, 18);
    return q(`What number comes after ${n}?`, n + 1, near(n + 1), "Count on one more.", `${n}, then ${n + 1}.`);
  }],
  ["explorer", 1, maths(L1, "Counting", "K.CC"), 20, () => {
    const n = int(2, 20);
    return q(`What number comes before ${n}?`, n - 1, near(n - 1), "Count back one.", `${n - 1} comes just before ${n}.`);
  }],
  ["explorer", 1, maths(L1, "Addition", "K.OA"), 40, (c) => {
    const a = int(1, 5), b = int(1, 5), who = pick(names[c]), thing = pick(things);
    return q(`${who} has ${a} ${thing} and gets ${b} more. How many now?`, a + b, near(a + b), "Count them all together.", `${a} + ${b} = ${a + b}.`);
  }],
  ["explorer", 2, maths(L1, "Subtraction", "1.OA"), 40, (c) => {
    const a = int(4, 10), b = int(1, a - 1), who = pick(names[c]), thing = pick(things);
    return q(`${who} has ${a} ${thing} and gives away ${b}. How many are left?`, a - b, near(a - b), "Take them away one at a time.", `${a} − ${b} = ${a - b}.`);
  }],
  ["explorer", 2, maths(L1, "Comparing numbers", "1.NBT"), 30, () => {
    const set = shuffled([...Array(20).keys()].map((i) => i + 1)).slice(0, 3);
    const top = Math.max(...set);
    return q(`Which is the biggest: ${set.join(", ")}?`, top, set.filter((n) => n !== top), "Which would you reach last when counting?", `${top} is the biggest.`);
  }],
  ["explorer", 3, maths(L1, "Addition and subtraction within 20", "1.OA"), 40, () => {
    const a = int(6, 12), b = int(3, 8);
    return q(`${a} + ${b} = ?`, a + b, near(a + b), "Start at the bigger number and count on.", `${a} + ${b} = ${a + b}.`);
  }],
  ["explorer", 3, maths(L1, "Doubles", "1.OA"), 10, () => {
    const a = int(1, 10);
    return q(`What is double ${a}?`, a * 2, near(a * 2), "Add the number to itself.", `${a} + ${a} = ${a * 2}.`);
  }],
  ["explorer", 2, maths(L1, "Shapes", "K.G"), 8, () => {
    const shapes = [["triangle", 3], ["square", 4], ["rectangle", 4], ["pentagon", 5], ["hexagon", 6], ["octagon", 8]];
    const [shape, sides] = pick(shapes);
    return q(`How many sides does a ${shape} have?`, sides, near(sides, 3), "Trace round it with your finger.", `A ${shape} has ${sides} sides.`);
  }],

  ["builder", 1, maths(L2, "Place value", "2.NBT"), 40, () => {
    const n = int(100, 999), place = pick([["hundreds", 100], ["tens", 10], ["ones", 1]]);
    const digit = Math.floor(n / place[1]) % 10;
    return q(`Which digit is in the ${place[0]} place in ${n}?`, digit, near(digit, 4), "Read hundreds, tens, then ones.", `In ${n}, the ${place[0]} digit is ${digit}.`);
  }],
  ["builder", 1, maths(L2, "Addition and subtraction", "2.NBT"), 50, () => {
    const a = int(20, 89), b = int(11, 79), add = random() < 0.5;
    const [x, y] = add || a >= b ? [a, b] : [b, a];
    const r = add ? x + y : x - y;
    return q(`${x} ${add ? "+" : "−"} ${y} = ?`, r, near(r, 10), "Work with the tens first, then the ones.", `${x} ${add ? "+" : "−"} ${y} = ${r}.`);
  }],
  ["builder", 2, maths(L3, "Multiplication", "3.OA"), 60, () => {
    const a = int(2, 10), b = int(2, 12);
    return q(`${a} × ${b} = ?`, a * b, near(a * b, a + 3), `Think of ${a} groups of ${b}.`, `${a} × ${b} = ${a * b}.`);
  }],
  ["builder", 2, maths(L3, "Division", "3.OA"), 40, (c) => {
    const each = int(2, 10), people = int(2, 9), thing = pick(things), who = pick(names[c]);
    return q(`${who} shares ${each * people} ${thing} equally among ${people} friends. How many does each get?`, each, near(each), `How many ${people}s make ${each * people}?`, `${each * people} ÷ ${people} = ${each}.`);
  }],
  ["builder", 2, maths(L2, "Money", "2.MD"), 40, (c) => {
    const price = int(2, 9) * 5, paid = price + int(1, 8) * 5, m = money[c], who = pick(names[c]);
    return q(`${who} buys a toy for ${m}${price} and pays with ${m}${paid}. How much change?`, `${m}${paid - price}`, near(paid - price, 10).map((n) => m + n), "Count up from the price to the money paid.", `${m}${paid} − ${m}${price} = ${m}${paid - price}.`);
  }],
  ["builder", 2, maths(L3, "Time", "3.MD"), 25, () => {
    const hour = int(1, 9), add = int(2, 3);
    return q(`It is ${hour} o'clock. What time will it be in ${add} hours?`, `${hour + add} o'clock`, near(hour + add, 3).map((n) => `${Number(n) || 12} o'clock`), "Count the hours forward.", `${hour} + ${add} = ${hour + add}.`);
  }],
  ["builder", 3, maths(L3, "Fractions", "3.NF"), 40, () => {
    const d = pick([2, 3, 4, 5, 10]), part = int(2, 10);
    const word = { 2: "half", 3: "one third", 4: "one quarter", 5: "one fifth", 10: "one tenth" }[d];
    return q(`What is ${word} of ${d * part}?`, part, near(part), `Split ${d * part} into ${d} equal groups.`, `${d * part} ÷ ${d} = ${part}.`);
  }],
  ["builder", 3, maths(L4, "Perimeter", "3.MD"), 30, () => {
    const a = int(3, 15), b = int(2, 12), p = 2 * (a + b);
    return q(`A rectangle is ${a} cm long and ${b} cm wide. What is its perimeter?`, `${p} cm`, near(p, 8).map((n) => `${n} cm`), "Add all four sides.", `${a} + ${b} + ${a} + ${b} = ${p} cm.`);
  }],
  ["builder", 3, maths(L4, "Rounding", "4.NBT"), 30, () => {
    const n = int(11, 989), r = Math.round(n / 10) * 10;
    return q(`Round ${n} to the nearest 10.`, r, [r + 10, r - 10, r + 20].filter((x) => x >= 0).map(String), "Look at the ones digit: 5 or more rounds up.", `${n} rounds to ${r}.`);
  }],

  ["innovator", 1, maths(L5, "Multiplying larger numbers", "5.NBT"), 40, () => {
    const a = int(12, 99), b = int(3, 25);
    return q(`${a} × ${b} = ?`, a * b, near(a * b, 20), "Split one number into tens and ones.", `${a} × ${b} = ${a * b}.`);
  }],
  ["innovator", 1, maths(L5, "Decimals", "5.NBT"), 40, () => {
    const a = int(11, 99), b = int(11, 99), show = (n) => (n / 10).toFixed(1);
    return q(`${show(a)} + ${show(b)} = ?`, show(a + b), near(a + b, 12).map((n) => show(Number(n))), "Line up the decimal points.", `${show(a)} + ${show(b)} = ${show(a + b)}.`);
  }],
  ["innovator", 1, maths(L5, "Area", "4.MD"), 30, () => {
    const a = int(4, 20), b = int(3, 15);
    return q(`What is the area of a rectangle ${a} m by ${b} m?`, `${a * b} m²`, near(a * b, 12).map((n) => `${n} m²`), "Multiply length by width.", `${a} × ${b} = ${a * b} m².`);
  }],
  ["innovator", 2, maths(L5, "Percentages", "6.RP"), 40, (c) => {
    const rate = pick([10, 20, 25, 50, 75]), whole = int(2, 30) * 20, part = (whole * rate) / 100, m = money[c];
    return q(`What is ${rate}% of ${m}${whole}?`, `${m}${part}`, near(part, 12).map((n) => m + n), "Find 10% or a quarter first.", `${rate}% of ${m}${whole} is ${m}${part}.`);
  }],
  ["innovator", 2, maths(L6, "Ratio", "6.RP"), 30, () => {
    const a = int(1, 5), b = int(2, 7), k = int(2, 8);
    return q(`Red and blue beads are in the ratio ${a}:${b}. There are ${a * k} red beads. How many are blue?`, b * k, near(b * k, 6), `How many times bigger is ${a * k} than ${a}?`, `Multiply both parts by ${k}: blue is ${b * k}.`);
  }],
  ["innovator", 2, maths(L6, "Fractions", "5.NF"), 30, () => {
    const d = pick([5, 7, 8, 9, 11, 12]), a = int(1, d - 2), b = int(1, d - 1 - a);
    return q(`${a}/${d} + ${b}/${d} = ?`, `${a + b}/${d}`, [`${a + b}/${d * 2}`, `${a + b + 1}/${d}`, `${a * b + d}/${d}`], "The bottom number stays the same.", `Add the tops: ${a + b}/${d}.`);
  }],
  ["innovator", 3, maths(L6, "Algebra", "6.EE"), 50, () => {
    const x = int(2, 15), m = int(2, 9), add = int(1, 30);
    return q(`If ${m}x + ${add} = ${m * x + add}, what is x?`, x, near(x), "Take away the added number, then divide.", `${m}x = ${m * x}, so x = ${x}.`);
  }],
  ["innovator", 3, maths(L6, "Mean average", "6.SP"), 30, () => {
    const mean = int(5, 30), d = int(1, 4), e = int(1, 4);
    const list = shuffled([mean - d, mean + d, mean - e, mean + e, mean]);
    return q(`What is the mean of ${list.join(", ")}?`, mean, near(mean), "Add them all, then divide by how many.", `The total is ${mean * 5}, and ${mean * 5} ÷ 5 = ${mean}.`);
  }],
  ["innovator", 3, maths(L6, "Negative numbers", "6.NS"), 30, () => {
    const start = int(1, 12), drop = int(start + 1, start + 12), r = start - drop;
    return q(`The temperature is ${start}°C and falls by ${drop} degrees. What is it now?`, `${r}°C`, [`${-r}°C`, `${r - 1}°C`, `${r + 2}°C`], "Count down past zero.", `${start} − ${drop} = ${r}.`);
  }],
  ["innovator", 3, maths(L6, "Angles", "7.G"), 30, () => {
    const a = int(25, 90), b = int(25, 80), c = 180 - a - b;
    return q(`Two angles of a triangle are ${a}° and ${b}°. What is the third?`, `${c}°`, near(c, 15).map((n) => `${n}°`), "The angles of a triangle add up to 180°.", `180 − ${a} − ${b} = ${c}.`);
  }],
];

// ---------- English and science word lists: "prompt word|answer" pairs ----------
const pairs = (text) => text.split(";").map((p) => p.trim().split("|"));
const fromPairs = (list, ask, hint, why) =>
  list.map(([word, answer]) => q(ask(word), answer, others(list.map((p) => p[1]), answer), hint, why(word, answer)));

const opposites = pairs("big|small; hot|cold; up|down; day|night; happy|sad; open|shut; fast|slow; wet|dry; full|empty; tall|short; in|out; old|new; good|bad; hard|soft; loud|quiet; push|pull");
const harderOpposites = pairs("ancient|modern; generous|mean; expand|shrink; arrive|depart; brave|cowardly; rough|smooth; accept|refuse; victory|defeat; increase|decrease; shallow|deep; rigid|flexible; scarce|plentiful");
const synonyms = pairs("big|large; happy|joyful; begin|start; quick|rapid; clever|intelligent; scared|afraid; tiny|minute; shout|yell; gift|present; choose|select; finish|complete; strange|peculiar; help|assist; end|conclude; angry|furious; calm|peaceful");
const plurals = pairs("cat|cats; box|boxes; baby|babies; leaf|leaves; child|children; mouse|mice; foot|feet; tooth|teeth; man|men; bus|buses; city|cities; knife|knives; goose|geese; potato|potatoes; sheep|sheep; woman|women");
const past = pairs("go|went; eat|ate; see|saw; run|ran; come|came; take|took; give|gave; write|wrote; buy|bought; sing|sang; swim|swam; catch|caught; bring|brought; teach|taught; fly|flew; know|knew");
const collective = pairs("lions|a pride; fish|a school; birds|a flock; bees|a swarm; wolves|a pack; cows|a herd; ships|a fleet; puppies|a litter; players|a team; stars|a constellation; flowers|a bunch; singers|a choir");
const initial = pairs("ball 🏐|b; cat 🐱|c; dog 🐶|d; fish 🐟|f; goat 🐐|g; hat 🎩|h; jam 🍓|j; kite 🪁|k; lion 🦁|l; moon 🌙|m; nest 🪺|n; pig 🐷|p; rat 🐀|r; sun ☀️|s; tree 🌳|t; van 🚐|v; web 🕸️|w; zebra 🦓|z");
const rhymes = pairs("cat|hat; dog|log; sun|run; bee|tree; cake|lake; ring|king; boat|coat; night|light; star|car; mouse|house; ball|wall; book|cook");
const wordClass = [
  ..."dog teacher river Lagos book happiness market garden".split(" ").map((w) => [w, "Noun"]),
  ..."run jump think write eat build climb swim".split(" ").map((w) => [w, "Verb"]),
  ..."blue tall happy noisy gentle bright heavy clever".split(" ").map((w) => [w, "Adjective"]),
  ..."quickly softly gently often bravely carefully loudly never".split(" ").map((w) => [w, "Adverb"]),
];

const englishSets = [
  ["explorer", 1, english(L1, "Phonics", "RF.K.3"), fromPairs(initial, (w) => `Which letter does "${w}" start with?`, "Say the word slowly.", (w, a) => `"${w}" starts with ${a}.`)],
  ["explorer", 2, english(L1, "Rhyming words", "RF.K.2"), fromPairs(rhymes, (w) => `Which word rhymes with "${w}"?`, "Listen to the end of the word.", (w, a) => `${w} and ${a} rhyme.`)],
  ["explorer", 3, english(L1, "Opposites", "L.1.5"), fromPairs(opposites, (w) => `What is the opposite of "${w}"?`, "Think of the reverse.", (w, a) => `The opposite of ${w} is ${a}.`)],
  ["builder", 1, english(L2, "Plurals", "L.2.1"), plurals.map(([w, a]) => q(`What is the plural of "${w}"?`, a, [...new Set([`${w}s`, `${w}es`, `${w}ies`])].filter((x) => x !== a).slice(0, 2), "More than one of them.", `One ${w}, two ${a}.`))],
  ["builder", 2, english(L3, "Past tense", "L.3.1"), past.map(([w, a]) => q(`What is the past tense of "${w}"?`, a, [`${w}ed`, `${w}ing`], "What did you do yesterday?", `Today I ${w}; yesterday I ${a}.`))],
  ["builder", 2, english(L3, "Parts of speech", "L.3.1"), wordClass.map(([w, a]) => q(`What kind of word is "${w}"?`, a, others(["Noun", "Verb", "Adjective", "Adverb"], a), "Is it a thing, an action or a description?", `"${w}" is used as a ${a.toLowerCase()}.`))],
  ["builder", 3, english(L4, "Synonyms", "L.4.5"), fromPairs(synonyms, (w) => `Which word means the same as "${w}"?`, "Swap it in a sentence.", (w, a) => `${w} and ${a} mean the same.`)],
  ["innovator", 1, english(L5, "Antonyms", "L.5.5"), fromPairs(harderOpposites, (w) => `Choose the antonym of "${w}".`, "An antonym means the opposite.", (w, a) => `${a} is the opposite of ${w}.`)],
  ["innovator", 2, english(L5, "Collective nouns", "L.2.1"), fromPairs(collective, (w) => `What do we call a group of ${w}?`, "A special word for many together.", (w, a) => `A group of ${w} is ${a}.`)],
  ["innovator", 3, english(L6, "Figurative language", "L.6.5"), [
    ["The wind whispered through the trees.", "Personification"], ["She is as brave as a lion.", "Simile"], ["Time is money.", "Metaphor"],
    ["Bang! went the door.", "Onomatopoeia"], ["Peter Piper picked a peck of pickled peppers.", "Alliteration"], ["I have told you a million times.", "Hyperbole"],
    ["The classroom was a zoo.", "Metaphor"], ["The stars danced in the sky.", "Personification"], ["He runs like the wind.", "Simile"],
    ["The bees buzzed by.", "Onomatopoeia"], ["This bag weighs a tonne!", "Hyperbole"], ["Silly snakes slide slowly.", "Alliteration"],
  ].map(([line, a]) => q(`Which is used here: "${line}"`, a, others(["Simile", "Metaphor", "Personification", "Onomatopoeia", "Alliteration", "Hyperbole"], a), "Think about what the sentence is doing.", `This is ${a.toLowerCase()}.`))],
];

// ---------- Science: "question|answer|wrong|wrong|explanation" ----------
const facts = (text, hint) =>
  text.trim().split("\n").map((line) => {
    const [question, answer, a, b, why] = line.split("|");
    return q(question, answer, [a, b], hint, why);
  });

const scienceSets = [
  ["explorer", 1, science(L1, "Living things", "K-LS1"), facts(`
Which of these is alive?|A goat|A stone|A chair|A goat grows, eats and moves by itself.
Which of these is not alive?|A toy car|A tree|A bird|A toy car does not grow or eat.
What does a baby plant grow from?|A seed|A stone|A leaf of paper|Seeds grow into new plants.
Which animal gives us milk?|Cow|Snake|Fish|Cows make milk for their calves.
Which animal lays eggs?|Hen|Dog|Goat|Hens lay eggs.
Where does a fish live?|In water|In a tree|Under a bed|Fish breathe in water.
What do bees make?|Honey|Bread|Rice|Bees make honey from nectar.
Which part of you pumps blood?|Heart|Hair|Nail|Your heart beats all day.`, "Think about what living things do.")],
  ["explorer", 2, science(L1, "Senses and the body", "1-LS1"), facts(`
What do you hear with?|Ears|Eyes|Knees|Sound goes into your ears.
What do you smell with?|Nose|Elbow|Toes|Your nose picks up smells.
What do you taste with?|Tongue|Ear|Finger|Your tongue has taste buds.
What do you see with?|Eyes|Nose|Mouth|Your eyes take in light.
What do you feel with?|Skin|Hair bow|Shoes|Skin lets you feel touch.
How many legs does a spider have?|8|6|4|All spiders have eight legs.
What do we brush to keep healthy?|Teeth|Books|Shoes|Brushing keeps teeth clean.
What should you do before eating?|Wash your hands|Shout|Run around|Washing removes germs.`, "Point to the part of your body.")],
  ["explorer", 3, science(L1, "Weather and the sky", "K-ESS2"), facts(`
What falls from clouds?|Rain|Sand|Leaves|Clouds hold tiny drops of water.
What shines in the day?|The Sun|A lamp post|The Moon only|The Sun lights the day.
What do you need when it rains?|An umbrella|Sunglasses|A fan|An umbrella keeps you dry.
Which is cold?|Ice|Fire|Soup|Ice is frozen water.
What moves the leaves on a tree?|Wind|Music|Colour|Wind is moving air.
When do we see stars best?|At night|At noon|At breakfast|The sky is dark at night.`, "Look out of the window in your mind.")],
  ["builder", 1, science(L2, "Plants", "2-LS2"), facts(`
Which part of a plant makes food?|Leaf|Root|Flower pot|Leaves use sunlight to make food.
Which part holds a plant in the soil?|Root|Petal|Fruit|Roots anchor the plant.
What carries water up a plant?|Stem|Seed coat|Petal|The stem carries water to the leaves.
What do plants need to make food?|Sunlight, water and air|Sweets and milk|Darkness only|This is photosynthesis.
Which part of a plant holds the seeds?|Fruit|Root|Bark|Fruits protect and spread seeds.
Who helps flowers make seeds?|Bees|Fish|Snails only|Bees carry pollen between flowers.`, "Picture a plant from roots to flower.")],
  ["builder", 2, science(L3, "Materials and forces", "3-PS2"), facts(`
Which is a solid?|Stone|Juice|Steam|A solid keeps its shape.
Which is a liquid?|Water|Wood|Air|A liquid can be poured.
Which is a gas?|Oxygen|Sand|Milk|A gas spreads to fill space.
What pulls things towards the Earth?|Gravity|Light|Sound|Gravity pulls everything down.
What slows a sliding box?|Friction|Colour|Smell|Friction rubs against movement.
Which material lets light pass through clearly?|Glass|Iron|Wood|Glass is transparent.
What happens to water at 0°C?|It freezes|It boils|It burns|Water becomes ice at 0°C.
What happens to water at 100°C?|It boils|It freezes|It turns to sand|Boiling water becomes steam.
Which would a magnet pull?|A steel pin|A rubber band|A paper cup|Steel contains iron.`, "Think about things in your home.")],
  ["builder", 3, science(L4, "Animals and habitats", "4-LS1"), facts(`
An animal that eats only plants is a ...|Herbivore|Carnivore|Omnivore|Herbivores eat plants.
An animal that eats only meat is a ...|Carnivore|Herbivore|Producer|Carnivores eat other animals.
An animal that eats plants and meat is an ...|Omnivore|Herbivore|Insect|Omnivores eat both.
Which animal has a backbone?|Frog|Earthworm|Jellyfish|Frogs are vertebrates.
What does a caterpillar become?|Butterfly|Frog|Spider|It changes inside a chrysalis.
What does a tadpole become?|Frog|Fish|Lizard|Tadpoles grow legs and become frogs.
Which animal is a mammal?|Bat|Penguin|Shark|Bats feed their young with milk.
Which habitat is very dry?|Desert|Rainforest|Pond|Deserts get very little rain.`, "Think about how the animal lives.")],
  ["innovator", 1, science(L5, "Earth and space", "5-ESS1"), facts(`
Which planet is closest to the Sun?|Mercury|Venus|Mars|Mercury orbits nearest the Sun.
Which is the largest planet?|Jupiter|Saturn|Earth|Jupiter is bigger than all the others.
Which planet is famous for its rings?|Saturn|Mars|Mercury|Saturn's rings are made of ice and rock.
What causes day and night?|The Earth spinning|The Sun switching off|Clouds moving|The Earth turns once a day.
How long does one orbit of the Sun take Earth?|About 365 days|About 30 days|About 24 hours|That is one year.
What is the Sun?|A star|A planet|A moon|The Sun is our nearest star.
What lights up the Moon?|Reflected sunlight|Its own fire|Electricity|The Moon reflects the Sun's light.
Which gas do we need to breathe?|Oxygen|Helium|Neon|Our cells use oxygen.`, "Picture the solar system.")],
  ["innovator", 2, science(L5, "The human body", "4-LS1"), facts(`
Which organ takes in oxygen?|Lungs|Liver|Kidneys|Lungs swap oxygen and carbon dioxide.
Which organ controls the body?|Brain|Stomach|Heart|The brain sends messages along nerves.
Which organs filter the blood to make urine?|Kidneys|Lungs|Intestines|Kidneys remove waste.
Where does digestion begin?|Mouth|Stomach|Large intestine|Chewing and saliva start it.
What protects the brain?|Skull|Ribs|Pelvis|The skull is a hard case.
Which cells carry oxygen?|Red blood cells|White blood cells|Skin cells|They contain haemoglobin.
Which cells fight infection?|White blood cells|Red blood cells|Bone cells|They attack germs.
Which food group builds muscles?|Proteins|Fats|Sugars|Beans, fish and eggs are rich in protein.`, "Think about what each organ does.")],
  ["innovator", 3, science(L6, "Energy, electricity and change", "MS-PS1"), facts(`
What must a circuit be for a bulb to light?|Complete|Broken|Wet|Current needs a closed loop.
Which is a conductor of electricity?|Copper|Plastic|Rubber|Metals let current flow.
Which is an insulator?|Rubber|Aluminium|Silver|Insulators block current.
Which energy source is renewable?|Solar|Coal|Petrol|The Sun will not run out soon.
Which is a fossil fuel?|Natural gas|Wind|Sunlight|It formed over millions of years.
Turning water vapour into liquid is called ...|Condensation|Evaporation|Melting|Cooling gas forms droplets.
Which is a chemical change?|Burning wood|Melting ice|Tearing paper|Burning makes new substances.
What is the unit of force?|Newton|Litre|Degree|Force is measured in newtons.
Which method separates sand from water?|Filtration|Freezing|Stirring|The filter traps the sand.
What is the chemical symbol for iron?|Fe|Ir|In|Fe comes from the Latin ferrum.`, "Recall what you have tested or seen.")],
];

// Animal facts make three questions each.
const animals = pairs("Dog|puppy; Cat|kitten; Cow|calf; Sheep|lamb; Goat|kid; Lion|cub; Horse|foal; Duck|duckling; Frog|tadpole; Deer|fawn; Owl|owlet; Eagle|eaglet; Pig|piglet; Kangaroo|joey; Swan|cygnet; Butterfly|caterpillar");
scienceSets.push(["explorer", 2, science(L1, "Animals and their young", "1-LS3"), fromPairs(animals, (w) => `What is a baby ${w.toLowerCase()} called?`, "Think of a farm or a story book.", (w, a) => `A baby ${w.toLowerCase()} is a ${a}.`)]);

// ---------- General knowledge, chosen to suit each curriculum ----------
const general = {
  ng: ["NERDC Social Studies", `
What is the capital of Nigeria?|Abuja|Lagos|Kano|Abuja is the capital city.
How many states does Nigeria have?|36|30|40|There are 36 states and the Federal Capital Territory.
What colours are on the Nigerian flag?|Green and white|Red and blue|Black and yellow|Green, white and green stripes.
Which two great rivers meet at Lokoja?|Niger and Benue|Nile and Congo|Volta and Gambia|The Benue joins the Niger there.
In which year did Nigeria become independent?|1960|1957|1975|Independence Day is 1 October 1960.`],
  uk: ["England Geography and History", `
What is the capital of England?|London|Manchester|York|London is the capital.
How many countries make up the United Kingdom?|4|3|6|England, Scotland, Wales and Northern Ireland.
What is the capital of Scotland?|Edinburgh|Glasgow|Dundee|Edinburgh is the capital.
Which river flows through London?|Thames|Severn|Mersey|The Thames runs through the city.
What is the capital of Wales?|Cardiff|Swansea|Bangor|Cardiff is the capital.`],
  us: ["US Social Studies", `
What is the capital of the United States?|Washington, D.C.|New York|Chicago|The government sits in Washington, D.C.
How many states are in the United States?|50|48|52|There are fifty states.
Which ocean is on the east coast of the USA?|Atlantic|Pacific|Indian|The Atlantic is to the east.
How many stripes are on the US flag?|13|50|10|One for each of the first thirteen colonies.
Which river is one of the longest in North America?|Mississippi|Amazon|Danube|The Mississippi flows south to the Gulf.`],
  cam: ["Cambridge Primary Global Perspectives", `
How many continents are there?|7|5|9|Africa, Antarctica, Asia, Europe, North America, Oceania and South America.
Which is the largest ocean?|Pacific|Atlantic|Indian|The Pacific is the biggest.
Which is the largest continent?|Asia|Africa|Europe|Asia covers the most land.
What should we do with used bottles?|Recycle them|Burn them|Throw them in rivers|Recycling saves materials.
Which imaginary line circles the middle of the Earth?|Equator|Prime Meridian|Tropic of Cancer|The Equator is halfway between the poles.`],
};

// ---------- Build ----------
const rows = [];
const seen = new Set();
const add = (curriculum, subject, standard, band, tier, item) => {
  const key = [curriculum, band, item.question].join("|");
  // A question must have one right answer, different from the wrong ones.
  const wrong = [...new Set(item.wrong)].filter((w) => w && w !== item.answer);
  if (seen.has(key) || wrong.length < 2) return false;
  seen.add(key);
  rows.push([curriculum, subject, standard, band, tier, item.question, item.answer, wrong, item.hint, item.why]);
  return true;
};

curricula.forEach((curriculum, c) => {
  seed = 1000 + c * 7919;
  for (const [band, tier, standard, count, make] of mathSkills) {
    // Small ranges run out of new questions, so give up after enough tries.
    for (let made = 0, tries = 0; made < count && tries < count * 8; tries++) {
      if (add(curriculum, "maths", standard[curriculum], band, tier, make(curriculum))) made++;
    }
  }
  for (const [subject, sets] of [["english", englishSets], ["science", scienceSets]]) {
    for (const [band, tier, standard, items] of sets) {
      for (const item of items) add(curriculum, subject, standard[curriculum], band, tier, item);
    }
  }
  const [standard, text] = general[curriculum];
  for (const band of ["builder", "innovator"]) {
    for (const item of facts(text, "Think about the world around you.")) add(curriculum, "general", standard, band, 2, item);
  }
});

const out = new URL("../src-tauri/seed/", import.meta.url);
mkdirSync(out, { recursive: true });
writeFileSync(new URL("questions.json", out), "[\n" + rows.map((r) => JSON.stringify(r)).join(",\n") + "\n]\n");

const distinct = new Set(rows.map((r) => r[5])).size;
console.log(`${rows.length} questions (${distinct} different wordings)`);
for (const key of [0, 1, 3]) {
  const counts = {};
  for (const r of rows) counts[r[key]] = (counts[r[key]] ?? 0) + 1;
  console.log(counts);
}
