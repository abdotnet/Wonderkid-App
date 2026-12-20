// Original, bundled learning content. Tier 1 is easiest, 3 is hardest, within each age band.
import type { Banded, Question, Story } from "./types";

/** [tier, word, clue] */
export const words: Banded<[number, string, string]> = {
  explorer: [
    [1, "CAT", "It purrs 🐱"], [1, "DOG", "It barks 🐶"], [1, "SUN", "It shines in the day ☀️"],
    [1, "HAT", "You wear it on your head 🎩"], [1, "BUS", "It takes many people 🚌"], [1, "PIG", "It says oink 🐷"],
    [2, "FISH", "It swims 🐟"], [2, "TREE", "It has leaves 🌳"], [2, "MOON", "You see it at night 🌙"],
    [2, "BOOK", "You read it 📖"], [2, "CAKE", "A birthday treat 🎂"], [2, "DUCK", "It says quack 🦆"],
    [3, "FROG", "It hops and says ribbit 🐸"], [3, "STAR", "It twinkles ⭐"], [3, "SHIP", "It sails on the sea 🚢"],
    [3, "DRUM", "You tap it to make a beat 🥁"],
  ],
  builder: [
    [1, "APPLE", "A crunchy fruit 🍎"], [1, "HOUSE", "A place to live 🏠"], [1, "TIGER", "A striped big cat 🐯"],
    [1, "RIVER", "Water that flows to the sea"], [1, "CLOCK", "It tells the time 🕒"],
    [2, "GARDEN", "Where flowers grow"], [2, "PLANET", "Earth is one 🌍"], [2, "BRIDGE", "It crosses over water 🌉"],
    [2, "CASTLE", "A king might live here 🏰"], [2, "ROCKET", "It flies to space 🚀"],
    [3, "BICYCLE", "Two wheels and pedals 🚲"], [3, "DOLPHIN", "A clever sea mammal 🐬"],
    [3, "VOLCANO", "A mountain that can erupt 🌋"], [3, "LIBRARY", "A place full of books 📚"],
    [3, "WEATHER", "Rain, wind and sunshine"],
  ],
  innovator: [
    [1, "SCIENTIST", "A person who does experiments"], [1, "MOUNTAIN", "A very high piece of land ⛰️"],
    [1, "LANGUAGE", "English or Yoruba, for example"], [1, "ELEPHANT", "The largest land animal 🐘"],
    [1, "COMPUTER", "It runs programs 💻"],
    [2, "ADVENTURE", "An exciting journey"], [2, "TELESCOPE", "It helps you see far into space 🔭"],
    [2, "ORCHESTRA", "Many musicians playing together"], [2, "EQUATION", "A maths sentence with an equals sign"],
    [2, "ALGORITHM", "Step-by-step instructions to solve a problem"],
    [3, "ENVIRONMENT", "The natural world around us"], [3, "ATMOSPHERE", "The layer of gases around a planet"],
    [3, "HYPOTHESIS", "An idea you test with an experiment"], [3, "PHOTOSYNTHESIS", "How plants make food from light"],
    [3, "ARCHITECTURE", "The design of buildings"],
  ],
};

/** [picture, word, first sound, rhyme family, syllables] */
export const soundWords: [string, string, string, string, number][] = [
  ["🐱", "cat", "c", "at", 1], ["🎩", "hat", "h", "at", 1], ["🦇", "bat", "b", "at", 1],
  ["🐶", "dog", "d", "og", 1], ["🐸", "frog", "f", "og", 1], ["🪵", "log", "l", "og", 1],
  ["🐝", "bee", "b", "ee", 1], ["🌳", "tree", "t", "ee", 1], ["🔑", "key", "k", "ee", 1],
  ["⭐", "star", "s", "ar", 1], ["🚗", "car", "c", "ar", 1], ["🫙", "jar", "j", "ar", 1],
  ["🎂", "cake", "c", "ake", 1], ["🐍", "snake", "s", "ake", 1], ["🌙", "moon", "m", "oon", 1],
  ["🥄", "spoon", "s", "oon", 1], ["🏠", "house", "h", "ouse", 1], ["🐭", "mouse", "m", "ouse", 1],
  ["🐯", "tiger", "t", "", 2], ["🍎", "apple", "a", "", 2], ["🐰", "rabbit", "r", "", 2], ["🐵", "monkey", "m", "", 2],
  ["🍌", "banana", "b", "", 3], ["🐘", "elephant", "e", "", 3], ["🦋", "butterfly", "b", "", 3], ["🦖", "dinosaur", "d", "", 3],
  ["🐊", "alligator", "a", "", 4], ["🍉", "watermelon", "w", "", 4], ["🐛", "caterpillar", "c", "", 4],
];

/** Compound words for older phonics work: [first, second, meaning hint] */
export const compounds: [string, string][] = [
  ["rain", "bow"], ["sun", "flower"], ["tooth", "brush"], ["butter", "fly"], ["foot", "ball"], ["star", "fish"],
  ["cup", "cake"], ["snow", "man"], ["book", "shelf"], ["lady", "bird"], ["pan", "cake"], ["sea", "horse"],
];

const q = (tier: number, question: string, answer: string, wrong: string[], hint: string, why: string): Question => ({
  tier, topic: "comprehension", question, answer, wrong, hint, why,
});

export const stories: Banded<Story> = {
  explorer: [
    { tier: 1, text: "Tobi has a red ball. He throws it to his dog. The dog runs and brings it back.", questions: [
      q(1, "What colour is the ball?", "Red", ["Blue", "Green"], "Look at the first sentence.", "The story says Tobi has a red ball."),
      q(1, "Who brings the ball back?", "The dog", ["A cat", "Tobi's mum"], "Who did Tobi throw it to?", "The dog runs and brings it back."),
    ] },
    { tier: 1, text: "Amara plants a seed. She gives it water every day. Soon a small green leaf appears.", questions: [
      q(1, "What did Amara plant?", "A seed", ["A shoe", "A spoon"], "It grows into a plant.", "Amara plants a seed."),
      q(2, "What did the seed need?", "Water", ["Sweets", "A hat"], "She gave it this every day.", "She gives it water every day."),
    ] },
    { tier: 2, text: "It was raining. Ben put on his yellow boots and jumped in a big puddle. Splash!", questions: [
      q(2, "What was the weather like?", "Rainy", ["Sunny", "Snowy"], "What makes puddles?", "The story begins: it was raining."),
      q(2, "What did Ben jump in?", "A puddle", ["A box", "A bed"], "It made a splash.", "Ben jumped in a big puddle."),
    ] },
    { tier: 3, text: "Little Owl could not sleep. The night was too quiet. Mum Owl sang a soft song, and Little Owl closed her eyes.", questions: [
      q(2, "Why could Little Owl not sleep?", "It was too quiet", ["It was too hot", "She was hungry"], "What was wrong with the night?", "The night was too quiet."),
      q(3, "What helped Little Owl sleep?", "A song", ["A snack", "A game"], "What did Mum Owl do?", "Mum Owl sang a soft song."),
    ] },
  ],
  builder: [
    { tier: 1, text: "Kemi found a small box under the old mango tree. Inside was a map with a cross drawn next to the school gate. After lunch she took a spade and set off.", questions: [
      q(1, "Where did Kemi find the box?", "Under a mango tree", ["In her bag", "On a shelf"], "It was outdoors.", "She found it under the old mango tree."),
      q(2, "Why did she take a spade?", "To dig where the cross was", ["To plant a tree", "To sweep the gate"], "Think about what a cross on a map means.", "A cross marks a spot, and a spade is for digging there."),
    ] },
    { tier: 2, text: "Every morning the baker's bell rang at six. One Tuesday it did not ring. Zara looked through the window and saw the baker fast asleep beside a tray of flat dough.", questions: [
      q(2, "When did the bell usually ring?", "At six", ["At noon", "At nine"], "Read the first sentence.", "The bell rang at six every morning."),
      q(3, "Why did the bell not ring?", "The baker had fallen asleep", ["The bell was stolen", "It was a holiday"], "What did Zara see?", "Zara saw the baker fast asleep, so nobody rang it."),
    ] },
    { tier: 2, text: "Max and Ife built a raft from empty bottles. It floated well with Max on it, but when Ife climbed on too, it began to sink. 'We need more bottles,' said Ife.", questions: [
      q(2, "What was the raft made of?", "Bottles", ["Wood", "Paper"], "They were empty.", "They built it from empty bottles."),
      q(3, "Why would more bottles help?", "They would let it carry more weight", ["They would make it look nicer", "They would make it sink faster"], "What happened with two children on board?", "More air-filled bottles give the raft more lift."),
    ] },
    { tier: 3, text: "Grandpa's glasses were missing. He checked the table, the chair and even the fridge. His granddaughter giggled and pointed at the top of his head.", questions: [
      q(1, "What had Grandpa lost?", "His glasses", ["His keys", "His hat"], "He needs them to see.", "Grandpa's glasses were missing."),
      q(3, "Why did the girl giggle?", "The glasses were on his head", ["The fridge was open", "Grandpa told a joke"], "Where did she point?", "She pointed at the top of his head: they were there all along."),
    ] },
  ],
  innovator: [
    { tier: 1, text: "The village well had run low for the third week. Ada noticed that the pipe from the hill spring was damp near the big rock, although no rain had fallen. She marked the spot with a stick and ran to find the engineer.", questions: [
      q(2, "What did the damp ground suggest?", "The pipe was leaking there", ["It had rained overnight", "The well was overflowing"], "No rain had fallen, so where could water come from?", "With no rain, the water must be escaping from the pipe."),
      q(1, "What did Ada do after marking the spot?", "Went to find the engineer", ["Repaired the pipe herself", "Went home to bed"], "Read the last sentence.", "She ran to find the engineer."),
    ] },
    { tier: 2, text: "Femi practised the speech until he could say it to the bathroom mirror without stopping. Yet when he saw two hundred faces in the hall, the first line vanished. He breathed out slowly, found his friend in the front row, and began by talking only to her.", questions: [
      q(2, "What caused Femi to forget his first line?", "Nerves at seeing a large audience", ["He had never practised", "The hall was too dark"], "What changed between the bathroom and the hall?", "He had practised well; the crowd made him nervous."),
      q(3, "How did he manage his nerves?", "By speaking to one familiar person", ["By reading faster", "By leaving the stage"], "Who did he look for?", "Talking to one friend made the crowd feel smaller."),
    ] },
    { tier: 3, text: "The museum label said the pot was two thousand years old. Lina frowned: painted on its side was a tiny bicycle. Either the label was wrong, she reasoned, or someone had painted the pot much later.", questions: [
      q(2, "Why did Lina doubt the label?", "Bicycles did not exist two thousand years ago", ["The pot was too clean", "The museum was new"], "When were bicycles invented?", "Bicycles are only about two hundred years old."),
      q(3, "What kind of thinking did Lina show?", "Testing a claim against evidence", ["Guessing at random", "Copying another visitor"], "She compared the label with what she saw.", "She noticed a clash between the claim and the evidence and listed explanations."),
    ] },
    { tier: 3, text: "For a month, Chidi recorded which of his two bean plants grew taller. The one by the window won easily. But he had also watered it twice as often, so he started the test again, giving both plants the same amount of water.", questions: [
      q(3, "Why did Chidi restart the test?", "Two things differed, so he could not tell which mattered", ["The plants died", "He lost his notes"], "What else was different besides the window?", "A fair test changes only one thing at a time."),
      q(2, "What did he keep the same the second time?", "The amount of water", ["The amount of light", "The height of the plants"], "Read the last sentence.", "He gave both plants the same amount of water."),
    ] },
  ],
};
