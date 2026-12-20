import { motion } from "framer-motion";
import { useState } from "react";
import { Avatar } from "../components/Avatar";
import { Classroom } from "../components/Classroom";
import { Button } from "../components/ui";
import { findGames } from "../games/registry";
import { badgeLabel } from "../lib/badges";
import { setSoundOn, soundOn } from "../lib/sound";
import { useApp } from "../lib/store";

const lessons: Record<string, { icon: string; colour: string }> = {
  "Mathematics World": { icon: "🔢", colour: "bg-blue-600" },
  "Language and Vocabulary": { icon: "📚", colour: "bg-emerald-700" },
  "Science and Discovery": { icon: "🔬", colour: "bg-rose-700" },
  "Brain Training and Logic": { icon: "🧩", colour: "bg-indigo-700" },
  "Coding and Technology": { icon: "🤖", colour: "bg-purple-700" },
  "General Knowledge and Creativity": { icon: "🎨", colour: "bg-orange-700" },
};

const tileColours = [
  "from-rose-200 to-orange-200",
  "from-sky-200 to-violet-200",
  "from-emerald-200 to-cyan-200",
  "from-amber-200 to-lime-200",
  "from-fuchsia-200 to-pink-200",
];

export function Hub() {
  const { child, go, openGame } = useApp();
  const shelf = useApp((s) => s.shelf);
  const category = shelf === "all" ? null : shelf;
  const setShelf = (next: string | null) => useApp.setState({ shelf: next });
  const [search, setSearch] = useState("");
  const [sound, setSound] = useState(soundOn);
  if (!child) return null;

  const { profile, points, badges, resumable, disabled } = child;
  const categories = [...new Set(findGames(profile.ageGroup, null, "", disabled).map((g) => g.category))];
  const shown = findGames(profile.ageGroup, category, search, disabled);

  return (
    <Classroom>
      {/* Room is left on the right for the sign-out button. */}
      <header className="absolute top-3 right-36 left-3 z-30 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 rounded-full bg-white/95 py-1 pr-5 pl-1 shadow-lg">
          <Avatar id={profile.avatar} frame={profile.frame} size={48} />
          <h1 className="playful text-xl font-bold text-indigo-900">Hi, {profile.nickname}!</h1>
          <p className="playful rounded-full bg-amber-200 px-3 py-1 text-sm font-bold">{points} points</p>
        </div>
        <div className="ml-auto flex gap-2">
          <Button variant="link" onClick={() => go("achievements")}>Achievements</Button>
          <Button
            variant="link"
            aria-pressed={sound}
            onClick={() => {
              setSoundOn(!sound);
              setSound(!sound);
            }}
          >
            {sound ? "🔊 Sounds on" : "🔇 Sounds off"}
          </Button>
          <Button variant="link" onClick={() => go("profiles")}>Change player</Button>
        </div>
      </header>

      {shelf === null ? (
        <div className="flex flex-col items-center gap-4 lg:flex-row lg:items-stretch">
          <motion.button
            type="button"
            initial={{ opacity: 0, rotateY: 90 }}
            animate={{ opacity: 1, rotateY: 0 }}
            whileHover={{ scale: 1.04, rotateY: -8 }}
            whileTap={{ scale: 0.96 }}
            style={{ transformPerspective: 800 }}
            onClick={() => setShelf("all")}
            className="playful flex min-h-48 w-full max-w-60 shrink-0 cursor-pointer flex-col items-center justify-center rounded-[2rem] border-8 border-white bg-[conic-gradient(from_20deg,#fb7185,#fbbf24,#4ade80,#38bdf8,#a78bfa,#fb7185)] p-3 shadow-2xl"
          >
            <span aria-hidden className="text-7xl">🎲</span>
            <span className="mt-2 rounded-full bg-indigo-950 px-5 py-1 text-xl font-bold text-white">All games</span>
          </motion.button>
          <ul aria-label="Lessons" className="grid w-full grid-cols-2 gap-3 sm:grid-cols-3">
            {categories.map((name, i) => (
              <li key={name}>
                <motion.button
                  type="button"
                  initial={{ opacity: 0, scale: 0.4 }}
                  animate={{ opacity: 1, scale: 1, transition: { delay: 0.1 + i * 0.07, type: "spring" } }}
                  whileHover={{ scale: 1.08, rotateX: 8, rotateY: -8 }}
                  whileTap={{ scale: 0.94 }}
                  style={{ transformPerspective: 700 }}
                  onClick={() => setShelf(name)}
                  className="playful flex h-full w-full cursor-pointer flex-col items-center gap-1"
                >
                  <span aria-hidden className={`flex size-24 items-center justify-center rounded-3xl border-4 border-white text-5xl shadow-xl ${lessons[name].colour}`}>
                    {lessons[name].icon}
                  </span>
                  <span className={`rounded-full px-3 py-1 text-center text-sm font-bold text-white shadow ${lessons[name].colour}`}>{name}</span>
                </motion.button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <section aria-label="Games" className="rounded-[2rem] border-8 border-white bg-white/95 p-4 shadow-2xl">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <Button variant="link" onClick={() => { setSearch(""); setShelf(null); }}>
              <span aria-hidden className="mr-1">⬅</span>Classroom
            </Button>
            <h2 className="playful text-2xl font-bold text-indigo-900">{category ?? "All games"}</h2>
            <input
              type="search"
              aria-label="Search games"
              placeholder="Search games"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="ml-auto min-h-11 rounded-full border-2 border-indigo-200 px-4"
            />
          </div>
          {shown.length === 0 && <p>No games found. Try another word.</p>}
          <ul className="grid gap-3 sm:grid-cols-3">
        {shown.map((g, i) => (
          <li key={g.id}>
            <motion.button
              type="button"
              initial={{ opacity: 0, rotateY: 90 }}
              animate={{ opacity: 1, rotateY: 0, transition: { delay: Math.min(i, 8) * 0.05 } }}
              whileHover={{ scale: 1.05, rotateX: 8, rotateY: -8 }}
              whileTap={{ scale: 0.95 }}
              style={{ transformPerspective: 700 }}
              onClick={() => openGame(g.id)}
              className={`h-full w-full cursor-pointer rounded-3xl border-4 border-b-8 border-white bg-gradient-to-br p-5 text-center shadow-lg ${tileColours[i % tileColours.length]}`}
            >
              <motion.span
                aria-hidden
                className="inline-block text-6xl"
                animate={{ rotate: [0, -10, 10, 0] }}
                transition={{ duration: 0.8, delay: i * 0.3, repeat: Infinity, repeatDelay: 4 }}
              >
                {g.icon}
              </motion.span>
              <strong className="playful block text-xl">{g.title}</strong>
              <span className="text-sm">{g.description}</span>
              {resumable.includes(g.id) && <span className="block text-sm font-bold text-indigo-800">Keep playing</span>}
            </motion.button>
          </li>
        ))}
          </ul>
        </section>
      )}
      {badges.length > 0 && (
        <ul aria-label="Badges" className="mt-3 flex flex-wrap justify-center gap-2 text-sm">
          {badges.map((b) => (
            <li key={b} className="rounded-full bg-amber-100 px-3 py-1 font-bold shadow">{badgeLabel(b)}</li>
          ))}
        </ul>
      )}
    </Classroom>
  );
}
