// Bundled, original avatar drawings. The ids must match AVATARS in src-tauri/src/accounts/profiles.rs.
const looks = {
  fox: { fur: "#fb923c", ears: "pointed", muzzle: "#fff7ed" },
  cat: { fur: "#a78bfa", ears: "pointed", muzzle: "#f5f3ff" },
  bear: { fur: "#b45309", ears: "round", muzzle: "#fde68a" },
  panda: { fur: "#f1f5f9", ears: "round", muzzle: "#ffffff" },
  frog: { fur: "#4ade80", ears: "round", muzzle: "#dcfce7" },
  bunny: { fur: "#f9a8d4", ears: "long", muzzle: "#fdf2f8" },
  owl: { fur: "#38bdf8", ears: "pointed", muzzle: "#fef9c3" },
  lion: { fur: "#facc15", ears: "round", muzzle: "#fefce8" },
} as const;

// Unlocked with points. Ids and prices are in src-tauri/src/accounts/rewards.rs.
const unlockable = {
  penguin: { fur: "#475569", ears: "round", muzzle: "#f8fafc" },
  tiger: { fur: "#f97316", ears: "round", muzzle: "#ffedd5" },
  koala: { fur: "#94a3b8", ears: "round", muzzle: "#f1f5f9" },
  unicorn: { fur: "#e9d5ff", ears: "pointed", muzzle: "#fdf4ff" },
  dragon: { fur: "#10b981", ears: "long", muzzle: "#d1fae5" },
} as const;

const all = { ...looks, ...unlockable };
const frames: Record<string, string> = { silver: "#94a3b8", gold: "#eab308", rainbow: "url(#rainbow)" };

/** The avatars anyone may pick. */
export const avatarIds: string[] = Object.keys(looks);

export function Avatar({ id, frame, size = 72 }: { id: string; frame?: string | null; size?: number }) {
  const { fur, ears, muzzle } = all[id as keyof typeof all] ?? looks.fox;
  const earColour = id === "panda" ? "#334155" : fur;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
      {frame === "rainbow" && (
        <linearGradient id="rainbow" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ef4444" />
          <stop offset="0.5" stopColor="#22c55e" />
          <stop offset="1" stopColor="#6366f1" />
        </linearGradient>
      )}
      {frame && frames[frame] && <circle cx="50" cy="50" r="47" fill="none" stroke={frames[frame]} strokeWidth="6" />}
      {ears === "pointed" && <path d="M14 48 20 8 46 30ZM86 48 80 8 54 30Z" fill={earColour} />}
      {ears === "round" && (
        <g fill={earColour}>
          <circle cx="24" cy="28" r="15" />
          <circle cx="76" cy="28" r="15" />
        </g>
      )}
      {ears === "long" && (
        <g fill={earColour}>
          <ellipse cx="34" cy="24" rx="10" ry="23" />
          <ellipse cx="66" cy="24" rx="10" ry="23" />
        </g>
      )}
      <circle cx="50" cy="58" r="36" fill={fur} />
      <ellipse cx="50" cy="70" rx="20" ry="15" fill={muzzle} />
      <g fill="#1e293b">
        <circle cx="37" cy="52" r="5" />
        <circle cx="63" cy="52" r="5" />
        <ellipse cx="50" cy="65" rx="6" ry="4" />
      </g>
      <path d="M41 75q9 8 18 0" fill="none" stroke="#1e293b" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
