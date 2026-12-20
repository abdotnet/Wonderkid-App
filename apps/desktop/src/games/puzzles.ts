// Memory, maze and robot puzzles. Mazes and robot courses are solvable by construction.
import { int, sample, shuffle } from "./random";
import type { Challenge, Context } from "./types";

export type Point = [number, number];
export const moves = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as const;
export type Move = keyof typeof moves;

export function find(grid: string[], mark: string): Point {
  const y = grid.findIndex((row) => row.includes(mark));
  return [grid[y].indexOf(mark), y];
}

export const open = (grid: string[], [x, y]: Point) => y >= 0 && y < grid.length && x >= 0 && x < grid[y].length && grid[y][x] !== "#";

/** Fewest moves from S to G, or null if the goal cannot be reached. */
export function shortest(grid: string[]): number | null {
  const start = find(grid, "S");
  const seen = new Set([start.join()]);
  let frontier: Point[] = [start];
  for (let distance = 0; frontier.length; distance++) {
    const next: Point[] = [];
    for (const [x, y] of frontier) {
      if (grid[y][x] === "G") return distance;
      for (const [dx, dy] of Object.values(moves)) {
        const to: Point = [x + dx, y + dy];
        if (open(grid, to) && !seen.has(to.join())) {
          seen.add(to.join());
          next.push(to);
        }
      }
    }
    frontier = next;
  }
  return null;
}

const faces = ["🐶", "🐱", "🐰", "🦊", "🐻", "🐼", "🐸", "🦁", "🐵", "🐷", "🐙", "🦋"];

export function memory(c: Context): Challenge[] {
  const base = { explorer: 3, builder: 5, innovator: 6 }[c.band];
  return [0, 1, 2].map((i) => {
    const pairs = Math.min(10, base + Math.floor((c.level - 1 + i) / 2));
    const chosen = sample(c.random, faces, pairs);
    return {
      kind: "memory",
      topic: "memory",
      prompt: "Find all the matching pairs",
      cards: shuffle(c.random, [...chosen, ...chosen]),
      hint: "Remember where you have already looked.",
      explanation: "Saying each animal's name helps you remember it.",
    };
  });
}

/** A perfect maze carved by depth-first search. */
export function carve(random: () => number, width: number, height: number): string[] {
  const cells = Array.from({ length: height }, () => Array<string>(width).fill("#"));
  const stack: Point[] = [[0, 0]];
  cells[0][0] = ".";
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const next = shuffle(random, Object.values(moves))
      .map(([dx, dy]) => [x + dx * 2, y + dy * 2, x + dx, y + dy])
      .find(([nx, ny]) => nx >= 0 && ny >= 0 && nx < width && ny < height && cells[ny][nx] === "#");
    if (!next) {
      stack.pop();
      continue;
    }
    const [nx, ny, wx, wy] = next;
    cells[wy][wx] = ".";
    cells[ny][nx] = ".";
    stack.push([nx, ny]);
  }
  cells[0][0] = "S";
  cells[height - 1][width - 1] = "G";
  return cells.map((row) => row.join(""));
}

export function maze(c: Context): Challenge[] {
  const base = { explorer: 5, builder: 7, innovator: 9 }[c.band];
  return [0, 1, 2].map((i) => {
    const grow = Math.floor((c.level - 1 + i) / 2) * 2;
    const width = Math.min(15, base + grow);
    const height = Math.min(9, base - 2 + grow + (base === 5 ? 2 : 0));
    return {
      kind: "maze",
      topic: "mazes",
      prompt: "Help the mouse reach the cheese",
      grid: carve(c.random, width, height),
      hint: "Trace the path back from the cheese.",
      explanation: "Good explorers remember which ways they have already tried.",
    };
  });
}

export function robot(c: Context): Challenge[] {
  const size = { explorer: 3, builder: 5, innovator: 6 }[c.band] + (c.level >= 4 ? 1 : 0);
  const walls = { explorer: 0.1, builder: 0.18, innovator: 0.25 }[c.band] + c.level * 0.02;
  return [0, 1, 2].map(() => {
    let grid: string[] = [];
    let best: number | null = null;
    // An open grid is always solvable, so the loop ends.
    for (let tries = 0; best === null || best < 2; tries++) {
      const density = tries > 50 ? 0 : walls;
      const cells: string[][] = Array.from({ length: size }, () => Array.from({ length: size }, () => (c.random() < density ? "#" : ".")));
      cells[size - 1][0] = "S";
      cells[int(c.random, 0, Math.floor(size / 2))][size - 1] = "G";
      grid = cells.map((row) => row.join(""));
      best = shortest(grid);
    }
    return {
      kind: "robot",
      topic: "coding",
      prompt: "Program the robot to reach the star, then press Run",
      grid,
      maxSteps: best + (c.level >= 3 ? 1 : 3),
      repeat: c.band !== "explorer",
      hint: "Plan one step at a time from the robot to the star.",
      explanation: "A program runs each instruction in order. Find the first step that goes wrong.",
    };
  });
}
