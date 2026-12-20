import { create } from "zustand";
import type { Account, Bootstrap, Child, PlayStatus } from "./api";

export type Screen =
  | "loading"
  | "welcome"
  | "register"
  | "login"
  | "reset"
  | "pinSetup"
  | "profiles"
  | "pinEntry"
  | "parent"
  | "hub"
  | "achievements"
  | "game";

interface AppState {
  screen: Screen;
  account: Account | null;
  child: Child | null;
  gameId: string | null;
  /** Today's screen time for the child playing; null until first measured. */
  play: PlayStatus | null;
  /** A round is open, so a time limit waits for it to end. */
  midRound: boolean;
  /** Take the grown-up straight to the "add a child" form. */
  addingChild: boolean;
  /** The open lesson in the classroom: a category, "all", or null for the classroom itself. */
  shelf: string | null;
  start: (bootstrap: Bootstrap) => void;
  go: (screen: Screen) => void;
  signedIn: (account: Account, hasPin: boolean) => void;
  signedOut: () => void;
  playAs: (child: Child) => void;
  openGame: (gameId: string) => void;
}

// A parent PIN is always set before any child screen can be reached.
const home = (hasPin: boolean): Screen => (hasPin ? "profiles" : "pinSetup");

export const useApp = create<AppState>((set) => ({
  screen: "loading",
  account: null,
  child: null,
  gameId: null,
  play: null,
  midRound: false,
  addingChild: false,
  shelf: null,
  start: ({ account, hasAccounts, hasPin }) =>
    set({ account, shelf: null, screen: account ? home(hasPin) : hasAccounts ? "login" : "welcome" }),
  // Changing player starts again at the classroom; coming back from a game does not.
  go: (screen) => set(screen === "profiles" ? { screen, shelf: null } : { screen }),
  signedIn: (account, hasPin) => set({ account, child: null, screen: home(hasPin) }),
  signedOut: () => set({ account: null, child: null, gameId: null, shelf: null, screen: "login" }),
  playAs: (child) => set({ child, screen: "hub" }),
  openGame: (gameId) => set({ gameId, screen: "game" }),
}));
