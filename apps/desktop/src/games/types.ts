import type { Question } from "../content/types";
import type { AgeGroup } from "../lib/api";

interface Common {
  /** A slug used for mastery tracking. */
  topic: string;
  prompt: string;
  hint: string;
  explanation: string;
}

/** The reusable game module contract: a game is a generator of these. */
export type Challenge = Common &
  (
    | { kind: "choose"; options: string[]; answer: number; visual?: string; passage?: string }
    /** `items` are in the correct order; the board shuffles them. */
    | { kind: "order"; items: string[]; shuffled: string[] }
    | { kind: "match"; left: string[]; right: string[]; answer: number[] }
    | { kind: "sort"; bins: string[]; items: { label: string; bin: number }[] }
    /** Every face appears exactly twice. */
    | { kind: "memory"; cards: string[] }
    /** '#' wall, '.' path, 'S' start, 'G' goal. */
    | { kind: "maze"; grid: string[] }
    | { kind: "robot"; grid: string[]; maxSteps: number; repeat: boolean }
    | { kind: "paint"; stamps: string[] }
  );

export interface Context {
  band: AgeGroup;
  /** 1 to 5. */
  level: number;
  /** Returns a number in [0, 1). Seeded, so a saved round can be rebuilt exactly. */
  random: () => number;
  /** Topics this child should practise. */
  focus: string[];
  /** Curriculum questions from the database, for the games that use them. */
  bank?: Question[];
}

export type Category =
  | "Mathematics World"
  | "Language and Vocabulary"
  | "Science and Discovery"
  | "Brain Training and Logic"
  | "Coding and Technology"
  | "General Knowledge and Creativity";

export interface GameManifest {
  id: string;
  title: string;
  icon: string;
  category: Category;
  description: string;
  instructions: string[];
  ageGroups: AgeGroup[];
  make: (context: Context) => Challenge[];
  /** Question bank subjects this game draws on. */
  subjects?: string[];
}
