import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { Bob } from "./Playground";

// An original classroom, drawn here so that nothing is downloaded or borrowed.
const letterColours = ["text-rose-200", "text-amber-200", "text-emerald-200", "text-sky-100"];
const alphabet = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];

function Window() {
  return (
    <svg viewBox="0 0 120 150" className="w-full">
      <rect x="4" y="4" width="112" height="142" rx="8" fill="#bae6fd" stroke="#fff" strokeWidth="8" />
      <circle cx="84" cy="40" r="18" fill="#fde047" />
      <path d="M8 120Q40 80 70 112T116 100V142H8Z" fill="#86efac" />
      <path d="M60 4V146M4 74H116" stroke="#fff" strokeWidth="6" />
      <path d="M0 0H34Q28 70 8 96L0 100ZM120 0H86Q92 70 112 96L120 100Z" fill="#fbbf24" />
    </svg>
  );
}

function Clock() {
  return (
    <svg viewBox="0 0 80 80" className="w-full">
      <circle cx="40" cy="40" r="36" fill="#fff" stroke="#f43f5e" strokeWidth="7" />
      <path d="M40 40V18M40 40L56 48" stroke="#1e1b4b" strokeWidth="5" strokeLinecap="round" />
      <circle cx="40" cy="40" r="5" fill="#1e1b4b" />
    </svg>
  );
}

/** Professor Hoot, the classroom's owl teacher. */
function Teacher() {
  return (
    <svg viewBox="0 0 200 250" className="w-full">
      {/* feet and body */}
      <path d="M70 232h24M106 232h24" stroke="#f59e0b" strokeWidth="12" strokeLinecap="round" />
      <ellipse cx="100" cy="150" rx="68" ry="84" fill="#8b5cf6" />
      <ellipse cx="100" cy="172" rx="44" ry="56" fill="#ede9fe" />
      <path d="M78 160q8 8 16 0q8 8 16 0q8 8 16 0M86 184q7 7 14 0q7 7 14 0" stroke="#c4b5fd" strokeWidth="4" fill="none" strokeLinecap="round" />
      {/* wings: one points at the lessons */}
      <path d="M38 126Q4 170 36 204Q52 176 54 140Z" fill="#6d28d9" />
      <path d="M160 130Q196 122 198 96Q172 98 146 116Z" fill="#6d28d9" />
      {/* face */}
      <path d="M44 84L50 46L80 66ZM156 84L150 46L120 66Z" fill="#8b5cf6" />
      <circle cx="76" cy="104" r="27" fill="#fff" stroke="#1e1b4b" strokeWidth="5" />
      <circle cx="124" cy="104" r="27" fill="#fff" stroke="#1e1b4b" strokeWidth="5" />
      <path d="M98 100h4" stroke="#1e1b4b" strokeWidth="5" />
      <circle cx="80" cy="106" r="11" fill="#1e1b4b" />
      <circle cx="120" cy="106" r="11" fill="#1e1b4b" />
      <circle cx="84" cy="102" r="4" fill="#fff" />
      <circle cx="124" cy="102" r="4" fill="#fff" />
      <path d="M90 126h20l-10 17z" fill="#f59e0b" />
      {/* mortarboard */}
      <path d="M100 26L162 46L100 66L38 46Z" fill="#1e1b4b" />
      <path d="M72 56v14q28 14 56 0V56L100 66Z" fill="#312e81" />
      <path d="M156 48v28" stroke="#fbbf24" strokeWidth="5" />
      <circle cx="156" cy="80" r="7" fill="#fbbf24" />
    </svg>
  );
}

function Table({ top, chair }: { top: string; chair: string }) {
  return (
    <svg viewBox="0 0 320 130" className="w-full">
      <path d="M30 20h52v70H30zM238 20h52v70h-52z" fill={chair} />
      <path d="M36 90v36M76 90v36M244 90v36M284 90v36" stroke={chair} strokeWidth="9" strokeLinecap="round" />
      <path d="M90 66L80 124M230 66L240 124" stroke="#92400e" strokeWidth="11" strokeLinecap="round" />
      <ellipse cx="160" cy="62" rx="130" ry="22" fill={top} />
      <path d="M110 56l46-6v12l-46 6zM162 50l46 6v12l-46-6z" fill="#fff" />
      <rect x="226" y="30" width="20" height="28" rx="4" fill="#22c55e" />
      <path d="M231 30l-4-18M237 30V8M242 30l5-16" stroke="#f43f5e" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function Classroom({ children }: { children: ReactNode }) {
  return (
    <main className="relative flex min-h-screen flex-col overflow-hidden bg-gradient-to-b from-indigo-400 via-sky-300 to-sky-200">
      <div aria-hidden className="playful flex justify-center gap-3 overflow-hidden bg-indigo-700 py-1 pt-18 text-2xl font-bold whitespace-nowrap select-none">
        {alphabet.map((letter, i) => (
          <span key={letter} className={letterColours[i % letterColours.length]}>
            {letter}
            <span className="text-base">{letter.toLowerCase()}</span>
          </span>
        ))}
      </div>

      <div aria-hidden className="pointer-events-none absolute inset-0 select-none">
        <div className="absolute top-40 left-3 hidden w-28 xl:block"><Window /></div>
        <div className="absolute top-36 right-6 hidden w-20 xl:block"><Clock /></div>
        {/* Hills painted on the wall, then the wooden floor. */}
        <svg className="absolute bottom-32 h-32 w-full" viewBox="0 0 800 120" preserveAspectRatio="none">
          <path d="M0 70Q100 0 220 70T460 60T800 40V120H0Z" fill="#86efac" />
          <path d="M0 100Q180 40 380 96T800 84V120H0Z" fill="#4ade80" />
        </svg>
        <div className="absolute bottom-0 h-32 w-full border-t-8 border-white bg-[repeating-linear-gradient(90deg,#fcd34d_0_78px,#f59e0b_78px_80px)]" />
        <div className="absolute bottom-1 left-2 w-[24vw] max-w-sm"><Table top="#60a5fa" chair="#14b8a6" /></div>
        <div className="absolute right-2 bottom-1 w-[24vw] max-w-sm"><Table top="#f472b6" chair="#f43f5e" /></div>
      </div>

      <div className="relative flex flex-1 items-center justify-center gap-4 px-4 pt-4 pb-36">
        <motion.div
          aria-hidden
          className="hidden w-[18vw] max-w-56 shrink-0 self-end md:block"
          initial={{ x: -80, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ type: "spring", bounce: 0.4 }}
        >
          <Bob>
            <Teacher />
          </Bob>
        </motion.div>
        <div className="w-full max-w-4xl min-w-0 flex-1">{children}</div>
      </div>
    </main>
  );
}
