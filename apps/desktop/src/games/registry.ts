import type { AgeGroup } from "../lib/api";
import * as k from "./knowledge";
import * as m from "./maths";
import * as p from "./puzzles";
import type { Category, GameManifest } from "./types";

const all: AgeGroup[] = ["explorer", "builder", "innovator"];
const young: AgeGroup[] = ["explorer", "builder"];
const older: AgeGroup[] = ["builder", "innovator"];

type Make = GameManifest["make"];
const game = (
  id: string, title: string, icon: string, category: Category, ageGroups: AgeGroup[], make: Make,
  description: string, ...instructions: string[]
): GameManifest => ({ id, title, icon, category, ageGroups, make, description, instructions });

const MATHS = "Mathematics World";
const LANGUAGE = "Language and Vocabulary";
const SCIENCE = "Science and Discovery";
const LOGIC = "Brain Training and Logic";
const CODING = "Coding and Technology";
const GENERAL = "General Knowledge and Creativity";

/** To add a game, write a generator and list it here. */
export const games: GameManifest[] = [
  game("number-quest", "Number Quest", "🔢", MATHS, young, m.numberQuest, "Count, find and order numbers.", "Count carefully.", "Tap your answer, or tap numbers in order."),
  game("math-master", "Math Master", "➗", MATHS, older, m.mathMaster, "Sums, fractions and matching.", "Work out each problem.", "Use paper if it helps."),
  game("algebra-adventure", "Algebra Adventure", "🧮", MATHS, older, m.algebra, "Find the mystery number.", "Work out what the box or letter stands for."),
  game("word-builder", "Word Builder", "🔤", LANGUAGE, all, k.wordBuilder, "Spell words from clues.", "Read the clue.", "Tap the letters in order."),
  game("phonics-fun", "Phonics Fun", "🗣️", LANGUAGE, young, k.phonics, "Sounds, rhymes and beats.", "Say each word out loud."),
  game("story-detective", "Story Detective", "🕵️", LANGUAGE, all, k.story, "Read a story and solve it.", "Read or listen to the story.", "Look back at it for clues."),
  game("science-explorer", "Science Explorer", "🔬", SCIENCE, all, k.scienceExplorer, "How does the world work?", "Answer, sort and order."),
  game("animal-kingdom", "Animal Kingdom", "🦁", SCIENCE, all, k.animalKingdom, "Babies, homes and groups.", "Match and sort the animals."),
  game("space-mission", "Space Mission", "🚀", SCIENCE, older, k.spaceMission, "Explore the solar system.", "Answer and put things in order."),
  game("memory-challenge", "Memory Challenge", "🧠", LOGIC, all, p.memory, "Find the matching pairs.", "Turn over two cards.", "Matching cards stay open."),
  game("logic-master", "Logic Master", "🧩", LOGIC, older, k.logicMaster, "Think it through.", "Read every clue before answering."),
  game("maze-adventure", "Maze Adventure", "🐭", LOGIC, all, p.maze, "Find the way to the cheese.", "Use the arrow keys, the arrow buttons or tap a nearby square."),
  game("code-robot", "Code Robot", "🤖", CODING, all, p.robot, "Give the robot instructions.", "Add arrows to your program.", "Press Run and watch."),
  game("debugging-detective", "Debugging Detective", "🐞", CODING, older, k.debugging, "Find the mistake in the steps.", "Spot the wrong line, or fix the order."),
  game("pattern-genius", "Pattern Genius", "🔁", CODING, all, m.patterns, "What comes next?", "Look for what repeats or grows."),
  game("world-explorer", "World Explorer", "🌍", GENERAL, older, k.worldExplorer, "Countries, capitals and continents.", "Match and choose."),
  game("quiz-champion", "Quiz Champion", "🏅", GENERAL, all, k.quizChampion, "A mix of everything.", "Choose the best answer."),
  game("creative-studio", "Creative Studio", "🎨", GENERAL, all, k.creativeStudio, "Draw and decorate.", "Pick a colour or a stamp.", "Press Finished when you like it."),
];

// The games that ask questions from the curriculum bank.
const bankSubjects: Record<string, string[]> = {
  "number-quest": ["maths"],
  "math-master": ["maths"],
  "science-explorer": ["science"],
  "quiz-champion": ["maths", "english", "science", "general"],
};
for (const g of games) g.subjects = bankSubjects[g.id];

export function findGames(
  ageGroup: AgeGroup,
  category: string | null,
  search: string,
  disabled: string[] = [],
): GameManifest[] {
  const term = search.trim().toLowerCase();
  return games.filter(
    (g) =>
      g.ageGroups.includes(ageGroup) &&
      !disabled.includes(g.id) &&
      (!category || g.category === category) &&
      (!term || `${g.title} ${g.description}`.toLowerCase().includes(term)),
  );
}
