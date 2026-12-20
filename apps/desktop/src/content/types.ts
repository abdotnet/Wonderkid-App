import type { AgeGroup } from "../lib/api";

export type Banded<T> = Record<AgeGroup, T[]>;

export interface Question {
  tier: number;
  topic: string;
  question: string;
  answer: string;
  wrong: string[];
  hint: string;
  why: string;
}

export interface Story {
  tier: number;
  text: string;
  questions: Question[];
}

/** A drag-and-drop sorting task. Each item is [label, index of its bin]. */
export interface Sorting {
  tier: number;
  topic: string;
  question: string;
  bins: string[];
  items: [string, number][];
  hint: string;
  why: string;
}

/** Steps listed in their correct order. */
export interface Sequence {
  tier: number;
  topic: string;
  question: string;
  steps: string[];
  hint: string;
  why: string;
}

/** Compact authoring form: [tier, question, answer, wrong answers, hint, explanation]. */
export type Row = [number, string, string, string[], string, string];

export const questions = (topic: string, rows: Row[]): Question[] =>
  rows.map(([tier, question, answer, wrong, hint, why]) => ({ tier, topic, question, answer, wrong, hint, why }));
