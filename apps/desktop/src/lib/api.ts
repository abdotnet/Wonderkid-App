import type { Question } from "../content/types";
import { invoke } from "@tauri-apps/api/core";

export interface Account {
  id: string;
  name: string;
  email: string;
}

export interface Bootstrap {
  hasAccounts: boolean;
  account: Account | null;
  hasPin: boolean;
}

export type SyncState = "disabled" | "pending" | "offline" | "synced" | "conflict" | "error";

export interface SyncStatus {
  state: SyncState;
  /** Unix seconds. */
  lastSyncedAt: number | null;
  /** Changes waiting to be uploaded. */
  pending: number;
  /** Changes the cloud refused; they stay on this computer. */
  failed: number;
}

export type AgeGroup = "explorer" | "builder" | "innovator";

export interface ProfileInput {
  nickname: string;
  age: number;
  avatar: string;
  /** null means: work it out from the age. */
  ageGroup: AgeGroup | null;
}

export interface Profile {
  id: string;
  nickname: string;
  age: number;
  avatar: string;
  ageGroup: AgeGroup;
  ageGroupOverridden: boolean;
  frame?: string | null;
}

export interface Child {
  profile: Profile;
  /** Everything ever earned. */
  points: number;
  /** Left to spend. */
  balance: number;
  badges: string[];
  /** Games with a saved position. */
  resumable: string[];
  /** By game id: the suggested level and the highest one reached. */
  levels: Record<string, { level: number; unlocked: number }>;
  weakTopics: string[];
  disabled: string[];
  settings: Settings;
}

export interface Settings {
  /** null means no daily limit. */
  dailyMinutes: number | null;
  maxLevel: number;
  /** Volumes from 0 to 100. */
  sound: number;
  music: number;
}

export interface PlayStatus {
  usedSeconds: number;
  /** null means no limit today. */
  remainingSeconds: number | null;
}

export interface Answer {
  topic: string;
  /** Solved without a wrong attempt. */
  correct: boolean;
  hintUsed: boolean;
}

export interface Finished {
  child: Child;
  stars: number;
  nextLevel: number;
  newBadges: string[];
}

export interface ShopItem {
  id: string;
  kind: "avatar" | "frame";
  price: number;
  owned: boolean;
}

export interface Rewards {
  balance: number;
  badges: { id: string; earned: boolean; current: number; target: number }[];
  shop: ShopItem[];
  rewards: { id: string; title: string; cost: number }[];
  claims: { id: string; title: string; cost: number; status: "waiting" | "given" | "returned" }[];
}

export interface TopicScore {
  topic: string;
  correct: number;
  total: number;
}

export interface Report {
  topics: TopicScore[];
  weeks: { start: number; correct: number; total: number }[];
  disabled: string[];
  disabledCategories: string[];
  /** Last 30 days; an empty id is time spent choosing games. */
  games: { gameId: string; seconds: number; rounds: number }[];
  /** Last 7 days, as days since 1970 where the computer is. */
  days: { day: number; seconds: number }[];
  settings: Settings;
}

export interface ApiError {
  code: string;
  message: string;
}

/**
 * The only boundary between the UI and the Rust core. Rust enforces who may call what:
 * profile changes need the parent PIN, and progress always belongs to the selected child.
 */
/** The curricula in the question bank; an empty choice means a mix of all of them. */
export const curricula: [string, string][] = [
  ["ng", "Nigeria (NERDC)"],
  ["uk", "England National Curriculum"],
  ["us", "US Common Core and NGSS"],
  ["cam", "Cambridge Primary"],
];

export const api = {
  questionBank: (subjects: string[]) => invoke<Question[] | null>("question_bank", { subjects }),
  curriculum: (profileId: string) => invoke<string | null>("curriculum", { profileId }),
  setCurriculum: (profileId: string, curriculum: string | null) => invoke<void>("set_curriculum", { profileId, curriculum }),
  bootstrap: () => invoke<Bootstrap>("bootstrap"),
  register: (name: string, email: string, password: string, remember: boolean) =>
    invoke<Account>("register", { name, email, password, remember }),
  login: (email: string, password: string, remember: boolean) =>
    invoke<Account>("login", { email, password, remember }),
  logout: () => invoke<void>("logout"),
  requestPasswordReset: (email: string) => invoke<void>("request_password_reset", { email }),
  syncStatus: () => invoke<SyncStatus>("sync_status"),
  syncNow: () => invoke<SyncStatus>("sync_now"),

  setPin: (pin: string) => invoke<void>("set_pin", { pin }),
  unlockParent: (pin: string) => invoke<void>("unlock_parent", { pin }),
  resetPin: (password: string, pin: string) => invoke<void>("reset_pin", { password, pin }),
  lockParent: () => invoke<void>("lock_parent"),

  listProfiles: () => invoke<Profile[]>("list_profiles"),
  createProfile: (input: ProfileInput) => invoke<Profile>("create_profile", { input }),
  updateProfile: (id: string, input: ProfileInput) => invoke<Profile>("update_profile", { id, input }),
  deleteProfile: (id: string) => invoke<void>("delete_profile", { id }),
  selectProfile: (id: string) => invoke<Child>("select_profile", { id }),

  gameState: (gameId: string) => invoke<string | null>("game_state", { gameId }),
  saveGameState: (gameId: string, state: string) => invoke<void>("save_game_state", { gameId, state }),
  /** `roundId` makes a repeated call harmless: a round is only rewarded once. */
  finishGame: (gameId: string, roundId: string, level: number, answers: Answer[]) =>
    invoke<Finished>("finish_game", { gameId, roundId, level, answers }),

  rewards: () => invoke<Rewards>("rewards"),
  childRewards: (profileId: string) => invoke<Rewards>("child_rewards", { profileId }),
  buyItem: (itemId: string) => invoke<Rewards>("buy_item", { itemId }),
  equipItem: (itemId: string) => invoke<Child>("equip_item", { itemId }),
  addReward: (profileId: string, title: string, cost: number) =>
    invoke<Rewards>("add_reward", { profileId, title, cost }),
  removeReward: (profileId: string, rewardId: string) =>
    invoke<Rewards>("remove_reward", { profileId, rewardId }),
  claimReward: (rewardId: string, claimId: string) => invoke<Rewards>("claim_reward", { rewardId, claimId }),
  resolveClaim: (profileId: string, claimId: string, given: boolean) =>
    invoke<Rewards>("resolve_claim", { profileId, claimId, given }),

  setGameEnabled: (profileId: string, gameId: string, enabled: boolean) =>
    invoke<void>("set_game_enabled", { profileId, gameId, enabled }),
  learningReport: (profileId: string) => invoke<Report>("learning_report", { profileId }),

  playTick: (gameId: string | null, utcOffsetMinutes: number) =>
    invoke<PlayStatus>("play_tick", { gameId, utcOffsetMinutes }),
  saveSettings: (profileId: string, settings: Settings) => invoke<void>("save_settings", { profileId, settings }),
  setCategoryEnabled: (profileId: string, category: string, enabled: boolean) =>
    invoke<void>("set_category_enabled", { profileId, category, enabled }),
  grantExtraTime: (profileId: string, utcOffsetMinutes: number) =>
    invoke<void>("grant_extra_time", { profileId, utcOffsetMinutes }),
  /** Saves into the Downloads folder and returns the file's path. */
  exportReport: (profileId: string, format: "csv" | "pdf") => invoke<string>("export_report", { profileId, format }),
  sharing: () => invoke<boolean>("sharing"),
  setSharing: (share: boolean) => invoke<void>("set_sharing", { share }),
  deleteAccount: (password: string) => invoke<void>("delete_account", { password }),
};

export function errorMessage(error: unknown): string {
  if (typeof error === "object" && error && "message" in error) return String(error.message);
  return "Something went wrong. Please try again.";
}
