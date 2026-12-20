import { motion } from "framer-motion";
import { Icon } from "../components/Icon";
import { Panel, Pill, Scene } from "../components/Scene";
import { Button } from "../components/ui";
import { useApp } from "../lib/store";

const worlds = [
  ["🔢", "Numbers", "bg-rose-200"],
  ["📚", "Words", "bg-amber-200"],
  ["🔬", "Science", "bg-emerald-200"],
  ["🧠", "Puzzles", "bg-sky-200"],
  ["🤖", "Coding", "bg-violet-200"],
  ["🎨", "Creating", "bg-pink-200"],
];

export function Welcome() {
  const go = useApp((s) => s.go);
  return (
    <Scene>
      <Panel>
        <div className="text-center">
          <h1 className="playful text-4xl font-bold text-blue-950">Let&apos;s play and learn!</h1>
          <p className="mt-2 text-lg text-blue-950">18 games that work without the internet. No adverts, no outside links.</p>
          <ul aria-label="Game worlds" className="my-5 flex flex-wrap justify-center gap-2">
            {worlds.map(([icon, name, colour], i) => (
              <motion.li
                key={name}
                className={`playful rounded-full px-4 py-2 font-bold shadow ${colour}`}
                initial={{ opacity: 0, scale: 0.5 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.2 + i * 0.1, type: "spring" }}
              >
                <span aria-hidden>{icon}</span> {name}
              </motion.li>
            ))}
          </ul>
          <p className="playful mb-2 font-bold text-blue-950">Grown-ups, start here 👋</p>
          <Button onClick={() => go("register")}>
            <Icon name="arrow" />
            Create parent account
          </Button>
          <p className="mt-4">
            <Pill icon="people" tone="purple" onClick={() => go("login")}>I already have an account</Pill>
          </p>
        </div>
      </Panel>
    </Scene>
  );
}
