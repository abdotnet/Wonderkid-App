import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { useState } from "react";
import { Avatar } from "../components/Avatar";
import { Bob } from "../components/Playground";
import { Panel, Scene } from "../components/Scene";
import { Alert, Button } from "../components/ui";
import { api, errorMessage } from "../lib/api";
import { useApp } from "../lib/store";

const colours = ["bg-rose-200", "bg-amber-200", "bg-emerald-200", "bg-sky-200", "bg-violet-200"];

export function Profiles() {
  const { go, playAs } = useApp();
  const [failure, setFailure] = useState<string>();
  const profiles = useQuery({ queryKey: ["profiles"], queryFn: api.listProfiles });

  async function choose(id: string) {
    try {
      playAs(await api.selectProfile(id));
    } catch (error) {
      setFailure(errorMessage(error));
    }
  }

  return (
    <Scene badge={false}>
      <Panel>
      <div className="flex flex-col items-center">
      <h1 className="playful text-center text-4xl font-bold text-indigo-900 sm:text-5xl">Who&apos;s playing?</h1>
      <p className="mt-2 mb-6 text-center text-lg text-indigo-950">Tap your picture to start! 🎉</p>
      {failure && <Alert>{failure}</Alert>}
      {profiles.error && <Alert>{errorMessage(profiles.error)}</Alert>}
      {profiles.data?.length === 0 && (
        <div className="mb-6 w-full max-w-sm rounded-3xl bg-sky-50 p-6 text-center">
          <p className="mb-4 text-lg">No players yet. Ask a grown-up to add you!</p>
          <Button
            onClick={() => {
              useApp.setState({ addingChild: true });
              go("pinEntry");
            }}
          >
            <span aria-hidden>➕</span>Add a child
          </Button>
        </div>
      )}
      <ul className="mb-8 flex flex-wrap justify-center gap-5">
        {profiles.data?.map((p, i) => (
          <li key={p.id}>
            <motion.button
              type="button"
              initial={{ opacity: 0, rotateY: 90 }}
              animate={{ opacity: 1, rotateY: 0 }}
              whileHover={{ scale: 1.08, rotateX: 10, rotateY: -12 }}
              whileTap={{ scale: 0.94 }}
              style={{ transformPerspective: 700 }}
              className={`playful flex w-40 cursor-pointer flex-col items-center rounded-3xl border-4 border-b-8 border-white p-4 text-xl font-bold shadow-xl ${colours[i % colours.length]}`}
              onClick={() => choose(p.id)}
            >
              <Bob delay={i * 0.3}>
                <Avatar id={p.avatar} frame={p.frame} size={104} />
              </Bob>
              {p.nickname}
            </motion.button>
          </li>
        ))}
      </ul>
      <Button variant="link" onClick={() => go("pinEntry")}>
        <span aria-hidden className="mr-1">🔒</span>Grown-ups
      </Button>
      </div>
      </Panel>
    </Scene>
  );
}
