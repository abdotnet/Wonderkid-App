import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { Bob } from "./Playground";
import { Icon, type IconName } from "./Icon";

// Soft edges, so the pictures melt into the sky and grass behind them.
const feather = (x: number, top: number, bottom: number) => {
  const mask = `linear-gradient(to right, transparent, black ${x}%, black ${100 - x}%, transparent), linear-gradient(to bottom, transparent, black ${top}%, black ${100 - bottom}%, transparent)`;
  return { maskImage: mask, maskComposite: "intersect" as const };
};

const features: [string, string][] = [
  ["🎮", "Fun Games"],
  ["🏆", "Earn Badges"],
  ["🎁", "Unlock Rewards"],
  ["📊", "Track Progress"],
];

function Art({ src, width, height }: { src: string; width: number; height: number }) {
  return (
    <motion.img
      src={src}
      alt=""
      width={width}
      height={height}
      className="pointer-events-none hidden w-[24vw] max-w-[29rem] shrink-0 self-end select-none lg:block"
      style={feather(7, 7, 7)}
      initial={{ opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", bounce: 0.4 }}
    />
  );
}

/** The WonderKid Games front page: logo, friends on both sides, and what you can do. */
export function Scene({ badge = true, children }: { badge?: boolean; children: ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[linear-gradient(to_bottom,#35bdf2_0%,#a5e2fb_42%,#dff6e4_62%,#a9dd4c_80%,#6cc22f_100%)]">
      <div aria-hidden className="pointer-events-none absolute inset-0 select-none">
        {["left-[2%] top-[14%] w-44", "right-[3%] top-[20%] w-32", "left-[26%] top-[11%] w-24"].map((at, i) => (
          <Bob key={at} delay={i} className={`absolute ${at}`}>
            <svg viewBox="0 0 100 50" fill="white" opacity="0.85">
              <circle cx="30" cy="32" r="16" />
              <circle cx="52" cy="24" r="22" />
              <circle cx="74" cy="33" r="15" />
              <rect x="28" y="32" width="48" height="16" rx="8" />
            </svg>
          </Bob>
        ))}
      </div>

      <header className="relative flex flex-wrap items-center justify-center gap-x-8 px-4 pt-2 xl:justify-between">
        <motion.img
          src="/scene/logo.jpg"
          alt="WonderKid Games"
          width={490}
          height={178}
          className="w-[clamp(13rem,26vw,28rem)]"
          style={feather(9, 8, 8)}
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", bounce: 0.5 }}
        />
        <p className="playful text-3xl font-extrabold [text-shadow:0_2px_0_white,0_0_10px_white] xl:text-5xl">
          <span className="text-blue-700">Play</span> <span className="text-amber-500">•</span>{" "}
          <span className="text-green-700">Learn</span> <span className="text-amber-500">•</span>{" "}
          <span className="text-purple-700">Grow</span>
        </p>
        <p
          className={`playful hidden items-center gap-3 rounded-3xl bg-amber-50 px-5 py-3 font-bold text-blue-950 shadow-lg xl:flex ${badge ? "" : "invisible"}`}
        >
          <span aria-hidden className="text-3xl">🎮</span>
          <span>A Fun Learning<br />Adventure Awaits!</span>
        </p>
      </header>

      <main className="relative flex flex-1 items-center justify-center gap-2 py-3">
        <Art src="/scene/boy.jpg" width={472} height={620} />
        <div className="flex w-full max-w-[52rem] min-w-0 flex-1 flex-col items-center px-4">{children}</div>
        <Art src="/scene/girl.jpg" width={449} height={606} />
      </main>

      <footer className="relative flex flex-wrap items-center justify-center gap-4 px-4 pb-3">
        <ul aria-label="What you can do" className="flex flex-wrap justify-center divide-x-2 divide-lime-200 rounded-full bg-amber-50/95 px-4 py-2 shadow-lg">
          {features.map(([icon, name]) => (
            <li key={name} className="playful flex items-center gap-2 px-4 py-1 font-bold text-blue-950">
              <span aria-hidden className="text-2xl">{icon}</span>
              {name}
            </li>
          ))}
        </ul>
        <p className="playful hidden rounded-3xl bg-purple-700 px-5 py-2 text-sm font-bold text-white shadow-lg xl:block">
          ⭐ WonderKid Games
          <span className="block font-normal italic">Play Smart, Dream Big!</span>
        </p>
      </footer>
    </div>
  );
}

/** The white rounded panel in the middle of the scene. */
export function Panel({ top, children }: { top?: ReactNode; children: ReactNode }) {
  return (
    <motion.div
      className="w-full overflow-hidden rounded-[2rem] border-4 border-white bg-white shadow-2xl"
      initial={{ opacity: 0, rotateX: -14, scale: 0.92 }}
      animate={{ opacity: 1, rotateX: 0, scale: 1 }}
      transition={{ type: "spring", bounce: 0.35, duration: 0.6 }}
      style={{ transformPerspective: 1200 }}
    >
      {top}
      <div className="p-5 sm:px-7">{children}</div>
    </motion.div>
  );
}

/** A soft pill for the second choice on a panel. */
export function Pill({
  icon,
  tone = "blue",
  onClick,
  children,
}: {
  icon: IconName;
  tone?: "blue" | "purple";
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`playful inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full px-4 py-2 font-bold shadow transition-transform hover:-translate-y-0.5 ${
        tone === "blue" ? "bg-blue-100 text-blue-900" : "bg-purple-100 text-purple-900"
      }`}
    >
      <Icon name={icon} />
      {children}
    </button>
  );
}
