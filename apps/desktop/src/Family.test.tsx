import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import type { BoardHost } from "./games/board";
import type { Challenge } from "./games/types";
import { api, type Child, type Profile, type Rewards } from "./lib/api";
import { useApp } from "./lib/store";

const account = { id: "1", name: "Ada", email: "ada@example.com" };
const mia: Profile = { id: "m", nickname: "Mia", age: 5, avatar: "cat", ageGroup: "explorer", ageGroupOverridden: false };
const child: Child = { profile: mia, points: 0, balance: 0, badges: [], resumable: [], levels: {}, weakTopics: [], disabled: [], settings: { dailyMinutes: null, maxLevel: 5, sound: 70, music: 0 } };

// Phaser needs a real canvas, so the board is replaced here and exercised in the browser tests.
const board = vi.hoisted(() => ({ host: null as BoardHost | null, challenge: null as Challenge | null, destroyed: 0 }));
vi.mock("./games/board", () => ({
  mountBoard: (_: HTMLElement, challenge: Challenge, host: BoardHost) => {
    Object.assign(board, { challenge, host });
    return { destroy: () => board.destroyed++ };
  },
}));

function open(screenName: "profiles" | "parent" = "profiles") {
  vi.spyOn(api, "bootstrap").mockResolvedValue({ hasAccounts: true, account, hasPin: true });
  vi.spyOn(api, "listProfiles").mockResolvedValue([mia]);
  vi.spyOn(api, "syncStatus").mockResolvedValue({ state: "disabled", lastSyncedAt: null, pending: 0, failed: 0 });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <App />
    </QueryClientProvider>,
  );
  if (screenName === "parent") {
    return waitFor(() => expect(useApp.getState().screen).toBe("profiles")).then(() => {
      act(() => useApp.getState().go("parent"));
      return userEvent.setup();
    });
  }
  return Promise.resolve(userEvent.setup());
}

beforeEach(() => {
  vi.restoreAllMocks();
  useApp.setState({ screen: "loading", account: null, child: null, gameId: null, play: null, midRound: false });
  Object.assign(board, { host: null, challenge: null, destroyed: 0 });
});

describe("child profiles", () => {
  it("adds a child with an age and avatar", async () => {
    const create = vi.spyOn(api, "createProfile").mockResolvedValue(mia);
    const user = await open("parent");

    await user.click(screen.getByRole("button", { name: "Add a child" }));
    await user.type(screen.getByLabelText("Nickname"), "Leo");
    await user.type(screen.getByLabelText("Age"), "7");
    await user.click(screen.getByRole("radio", { name: "frog" }));
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(create).toHaveBeenCalledWith({ nickname: "Leo", age: 7, avatar: "frog", ageGroup: null });
  });

  it("deletes only after confirmation", async () => {
    const remove = vi.spyOn(api, "deleteProfile").mockResolvedValue();
    const user = await open("parent");

    await user.click(await screen.findByRole("button", { name: "Delete Mia" }));
    await user.click(screen.getByRole("button", { name: "Keep" }));
    expect(remove).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Delete Mia" }));
    await user.click(screen.getByRole("button", { name: "Yes, delete" }));
    expect(remove).toHaveBeenCalledWith("m");
  });
});

/** Solves whatever is on the board and moves on. */
async function solveOne(user: ReturnType<typeof userEvent.setup>) {
  await waitFor(() => expect(board.host).not.toBeNull());
  const host = board.host!;
  board.host = null;
  act(() => host.solved(true));
  await user.click(screen.getByRole("button", { name: "Next" }));
}

async function openGame(title: RegExp, as: Child = child) {
  vi.spyOn(api, "selectProfile").mockResolvedValue(as);
  const user = await open();
  await user.click(await screen.findByRole("button", { name: "Mia" }));
  await user.click(screen.getByRole("button", { name: "All games" }));
  await user.click(screen.getByRole("button", { name: title }));
  return user;
}

describe("playing a game", () => {
  it("shows instructions, autosaves, gives help after a mistake and reports the result", async () => {
    const save = vi.spyOn(api, "saveGameState").mockResolvedValue();
    const finish = vi
      .spyOn(api, "finishGame")
      .mockResolvedValue({ child: { ...child, points: 30 }, stars: 3, nextLevel: 2, newBadges: ["first-game"] });
    const user = await openGame(/Number Quest/);

    expect(screen.getByText("Count carefully.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "2" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Play" }));

    await waitFor(() => expect(board.host).not.toBeNull());
    act(() => board.host!.wrong());
    expect(screen.getByText("Good try! Have another go.")).toBeInTheDocument();
    expect(screen.getByText(`Hint: ${board.challenge!.hint}`)).toBeInTheDocument();

    for (let i = 0; i < 5; i++) await solveOne(user);

    expect(await screen.findByRole("status", { name: "You earned 3 stars" })).toBeInTheDocument();
    // Four positions and the completed round, saved before it is recorded.
    expect(save).toHaveBeenCalledTimes(5);
    expect(screen.getByText("New badge: 🌟 First game")).toBeInTheDocument();
    const [gameId, roundId, level, answers] = finish.mock.calls[0];
    expect(JSON.parse(save.mock.calls[4][1]).id).toBe(roundId);
    expect([gameId, level, answers.length]).toEqual(["number-quest", 1, 5]);
    expect(answers.map((a) => a.correct)).toEqual([false, true, true, true, true]);
    expect(board.destroyed).toBe(5);
    expect(screen.getByRole("button", { name: "Keep going" })).toBeInTheDocument();
  });

  it("resumes exactly where the child stopped", async () => {
    const saved = { v: 1, id: "r", level: 2, seed: 42, focus: [], index: 3, answers: Array(3).fill({ topic: "counting", correct: true, hintUsed: false }) };
    vi.spyOn(api, "gameState").mockResolvedValue(JSON.stringify(saved));
    const user = await openGame(/Number Quest/, { ...child, resumable: ["number-quest"] });

    await user.click(screen.getByRole("button", { name: "Keep playing" }));
    expect(await screen.findByText("4 of 5")).toBeInTheDocument();
    expect(screen.getByText("Level 2")).toBeInTheDocument();
    expect(screen.getByText("Score 3")).toBeInTheDocument();
  });

  it("hides games a parent has turned off", async () => {
    vi.spyOn(api, "selectProfile").mockResolvedValue({ ...child, disabled: ["number-quest"] });
    const user = await open();
    await user.click(await screen.findByRole("button", { name: "Mia" }));
    await user.click(screen.getByRole("button", { name: "All games" }));
    expect(screen.queryByRole("button", { name: /Number Quest/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Phonics Fun/ })).toBeInTheDocument();
  });
});

const extras = {
  disabled: [],
  disabledCategories: [],
  games: [{ gameId: "maze-adventure", seconds: 90, rounds: 3 }],
  days: [],
  settings: { dailyMinutes: null, maxLevel: 5, sound: 70, music: 0 },
};

describe("parental controls", () => {
  it("sets a limit, turns off a game and a category, and gives extra time", async () => {
    vi.spyOn(api, "learningReport").mockResolvedValue({ topics: [], weeks: [], ...extras });
    const save = vi.spyOn(api, "saveSettings").mockResolvedValue();
    const game = vi.spyOn(api, "setGameEnabled").mockResolvedValue();
    const category = vi.spyOn(api, "setCategoryEnabled").mockResolvedValue();
    const extra = vi.spyOn(api, "grantExtraTime").mockResolvedValue();
    const user = await open("parent");

    await user.click(await screen.findByRole("button", { name: "Controls for Mia" }));
    await user.type(await screen.findByLabelText(/Minutes allowed/), "30");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(save).toHaveBeenCalledWith("m", { dailyMinutes: 30, maxLevel: 5, sound: 70, music: 0 });
    await user.click(screen.getByRole("checkbox", { name: "Maze Adventure" }));
    expect(game).toHaveBeenCalledWith("m", "maze-adventure", false);
    await user.click(screen.getByRole("checkbox", { name: "Coding and Technology" }));
    expect(category).toHaveBeenCalledWith("m", "Coding and Technology", false);
    await user.click(screen.getByRole("button", { name: "Give 15 more minutes today" }));
    expect(extra).toHaveBeenCalledWith("m", expect.any(Number));
  });

  it("shares children's data only when asked, and deletes only with the password", async () => {
    vi.spyOn(api, "sharing").mockResolvedValue(false);
    const share = vi.spyOn(api, "setSharing").mockResolvedValue();
    const remove = vi.spyOn(api, "deleteAccount").mockResolvedValue();
    const user = await open("parent");

    const box = await screen.findByRole("checkbox", { name: /Upload my children/ });
    await waitFor(() => expect(box).toBeEnabled());
    expect(box).not.toBeChecked();
    await user.click(box);
    expect(share).toHaveBeenCalledWith(true);
    await user.click(screen.getByRole("button", { name: "Delete my account and data" }));
    await user.type(screen.getByLabelText("Your account password"), "correct horse");
    await user.click(screen.getByRole("button", { name: "Delete everything" }));
    expect(remove).toHaveBeenCalledWith("correct horse");
  });
});

describe("screen time", () => {
  it("warns gently and lets the round finish", async () => {
    vi.spyOn(api, "playTick").mockResolvedValue({ usedSeconds: 1500, remainingSeconds: 240 });
    const user = await openGame(/Number Quest/);
    expect(await screen.findByText(/About five minutes left/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Play" }));

    act(() => useApp.setState({ play: { usedSeconds: 1800, remainingSeconds: 0 } }));
    expect(screen.getByText("Finish this one, then it's break time.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("asks for a break once the time is used up", async () => {
    vi.spyOn(api, "playTick").mockResolvedValue({ usedSeconds: 1800, remainingSeconds: 0 });
    vi.spyOn(api, "selectProfile").mockResolvedValue(child);
    const user = await open();
    await user.click(await screen.findByRole("button", { name: "Mia" }));
    expect(await screen.findByRole("dialog", { name: "Time for a break" })).toBeInTheDocument();
  });
});

describe("the parent's report", () => {
  it("shows strengths, gaps and time spent, and exports them", async () => {
    vi.spyOn(api, "learningReport").mockResolvedValue({
      topics: [
        { topic: "counting", correct: 9, total: 10 },
        { topic: "sounds", correct: 1, total: 5 },
        { topic: "shapes", correct: 1, total: 1 },
      ],
      weeks: [{ start: 0, correct: 10, total: 16 }],
      ...extras,
    });
    const user = await open("parent");

    await user.click(await screen.findByRole("button", { name: "Learning for Mia" }));
    const strengths = await screen.findByRole("region", { name: "Strengths" });
    await waitFor(() => expect(strengths).toHaveTextContent("Counting: 90%"));
    expect(screen.getByRole("region", { name: "Needs practice" })).toHaveTextContent("Sounds: 20%");
    expect(screen.queryByText(/Shapes/)).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Progress over time" })).toHaveTextContent("63% of 16");
    expect(screen.getByRole("region", { name: "Time spent" })).toHaveTextContent("Maze Adventure: 2 min, 3 rounds");

    const save = vi.spyOn(api, "exportReport").mockResolvedValue("C:/Downloads/report.pdf");
    await user.click(screen.getByRole("button", { name: "Export PDF" }));
    expect(save).toHaveBeenCalledWith("m", "pdf");
    expect(await screen.findByText("Saved to C:/Downloads/report.pdf")).toBeInTheDocument();
  });
});

const rewards: Rewards = {
  balance: 60,
  badges: [{ id: "star-collector", earned: false, current: 60, target: 100 }],
  shop: [{ id: "penguin", kind: "avatar", price: 40, owned: false }],
  rewards: [{ id: "r1", title: "Park trip", cost: 50 }],
  claims: [],
};

describe("rewards", () => {
  it("shows progress, unlocks an avatar and keeps one claim id across a retry", async () => {
    vi.spyOn(api, "selectProfile").mockResolvedValue({ ...child, points: 60, balance: 60 });
    vi.spyOn(api, "rewards").mockResolvedValue(rewards);
    const buy = vi.spyOn(api, "buyItem").mockResolvedValue(rewards);
    const claim = vi.spyOn(api, "claimReward").mockRejectedValueOnce({ message: "Busy." }).mockResolvedValue(rewards);
    const user = await open();
    await user.click(await screen.findByRole("button", { name: "Mia" }));
    await user.click(screen.getByRole("button", { name: "Achievements" }));

    expect(await screen.findByText("Earn 100 points (60 of 100)")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Unlock penguin" }));
    expect(buy).toHaveBeenCalledWith("penguin");
    await user.click(screen.getByRole("button", { name: "Ask for Park trip" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Busy.");
    await user.click(screen.getByRole("button", { name: "Ask for Park trip" }));
    expect(claim.mock.calls[0]).toEqual(claim.mock.calls[1]);
  });

  it("lets a parent add a reward and settle a claim", async () => {
    vi.spyOn(api, "childRewards").mockResolvedValue({
      ...rewards,
      claims: [{ id: "c1", title: "Extra story", cost: 20, status: "waiting" }],
    });
    const add = vi.spyOn(api, "addReward").mockResolvedValue(rewards);
    const resolve = vi.spyOn(api, "resolveClaim").mockResolvedValue(rewards);
    const user = await open("parent");

    await user.click(await screen.findByRole("button", { name: "Rewards for Mia" }));
    await user.click(await screen.findByRole("button", { name: "Return points" }));
    expect(resolve).toHaveBeenCalledWith("m", "c1", false);
    await user.type(screen.getByLabelText("New reward"), "Baking day");
    await user.click(screen.getByRole("button", { name: "Add reward" }));
    expect(add).toHaveBeenCalledWith("m", "Baking day", 100);
  });
});

describe("saving a result", () => {
  it("keeps a finished round until it has been recorded", async () => {
    vi.spyOn(api, "saveGameState").mockResolvedValue();
    const answers = Array(5).fill({ topic: "counting", correct: true, hintUsed: false });
    vi.spyOn(api, "gameState").mockResolvedValue(JSON.stringify({ v: 1, id: "r9", level: 1, seed: 1, focus: [], index: 5, answers }));
    const finish = vi
      .spyOn(api, "finishGame")
      .mockRejectedValueOnce({ message: "The disk is busy." })
      .mockResolvedValue({ child, stars: 3, nextLevel: 2, newBadges: [] });
    const user = await openGame(/Number Quest/, { ...child, resumable: ["number-quest"] });

    await user.click(screen.getByRole("button", { name: "Keep playing" }));
    await user.click(await screen.findByRole("button", { name: "Try saving again" }));
    expect(await screen.findByRole("status", { name: "You earned 3 stars" })).toBeInTheDocument();
    expect(finish.mock.calls.map((c) => c[1])).toEqual(["r9", "r9"]);
  });
});
