// The ids and unlock conditions live in src-tauri/src/accounts/rewards.rs.
export const badges: Record<string, { icon: string; title: string; how: string }> = {
  "first-game": { icon: "🌟", title: "First game", how: "Finish a round" },
  explorer: { icon: "🧭", title: "Trailblazer", how: "Try 3 different games" },
  "all-rounder": { icon: "🌈", title: "All-rounder", how: "Try 10 different games" },
  "sharp-thinker": { icon: "🧠", title: "Sharp thinker", how: "Earn 3 stars 5 times" },
  climber: { icon: "🧗", title: "Climber", how: "Reach level 3 in a game" },
  "star-collector": { icon: "🏆", title: "Star collector", how: "Earn 100 points" },
  "treasure-hunter": { icon: "💎", title: "Treasure hunter", how: "Earn 500 points" },
};

export const badgeLabel = (id: string) => (badges[id] ? `${badges[id].icon} ${badges[id].title}` : id);
