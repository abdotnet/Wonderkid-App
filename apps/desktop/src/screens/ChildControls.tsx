import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { utcOffset } from "../components/ChildSession";
import { Alert, Button, Card, Field } from "../components/ui";
import { findGames } from "../games/registry";
import { api, curricula, errorMessage, type Profile, type Settings } from "../lib/api";

/** Limits, allowed games, difficulty and sound for one child. */
export function ChildControls({ profile, onDone }: { profile: Profile; onDone: () => void }) {
  const client = useQueryClient();
  const [message, setMessage] = useState<{ failed: boolean; text: string }>();
  const report = useQuery({ queryKey: ["report", profile.id], queryFn: () => api.learningReport(profile.id) });
  const data = report.data;
  const curriculum = useQuery({ queryKey: ["curriculum", profile.id], queryFn: () => api.curriculum(profile.id) });

  async function run(action: () => Promise<void>, saved?: string) {
    setMessage(undefined);
    try {
      await action();
      await client.invalidateQueries({ queryKey: ["report", profile.id] });
      if (saved) setMessage({ failed: false, text: saved });
    } catch (error) {
      setMessage({ failed: true, text: errorMessage(error) });
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const limit = String(form.get("limit")).trim();
    const settings: Settings = {
      dailyMinutes: limit === "" ? null : Number(limit),
      maxLevel: Number(form.get("maxLevel")),
      sound: Number(form.get("sound")),
      music: Number(form.get("music")),
    };
    run(() => api.saveSettings(profile.id, settings), "Saved.");
  }

  const games = findGames(profile.ageGroup, null, "");
  const categories = [...new Set(games.map((g) => g.category))];

  return (
    <Card title={`Controls for ${profile.nickname}`} wide mascot="⚙️">
      {message?.failed && <Alert>{message.text}</Alert>}
      {message && !message.failed && <p role="status" className="mb-3 text-green-800">{message.text}</p>}
      {report.error && <Alert>{errorMessage(report.error)}</Alert>}
      {data && (
        <>
          <form onSubmit={save} className="mb-6">
            <Field label="Minutes allowed each day (leave empty for no limit)" name="limit" type="number" min={5} max={600} defaultValue={data.settings.dailyMinutes ?? ""} />
            <Field label="Hardest level allowed (1 to 5)" name="maxLevel" type="number" min={1} max={5} required defaultValue={data.settings.maxLevel} />
            <Field label="Sound effects and reading volume" name="sound" type="range" min={0} max={100} defaultValue={data.settings.sound} />
            <Field label="Music volume" name="music" type="range" min={0} max={100} defaultValue={data.settings.music} />
            <Button type="submit">Save</Button>
          </form>
          <p className="mb-5">
            <Button variant="link" onClick={() => run(() => api.grantExtraTime(profile.id, utcOffset()), "15 more minutes for today.")}>
              Give 15 more minutes today
            </Button>
          </p>

          <label className="mb-5 block font-bold">
            Curriculum for quiz, maths and science questions
            <select
              className="mt-1 block min-h-11 w-full rounded-xl border-2 border-indigo-200 px-3 font-normal"
              value={curriculum.data ?? ""}
              onChange={(e) =>
                run(async () => {
                  await api.setCurriculum(profile.id, e.target.value || null);
                  await client.invalidateQueries({ queryKey: ["curriculum", profile.id] });
                }, "Curriculum saved.")
              }
            >
              <option value="">A mix of all of them</option>
              {curricula.map(([id, name]) => (
                <option key={id} value={id}>{name}</option>
              ))}
            </select>
          </label>

          <fieldset className="mb-4">
            <legend className="font-bold">Categories</legend>
            <div className="grid gap-1 sm:grid-cols-2">
              {categories.map((c) => (
                <label key={c} className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" checked={!data.disabledCategories.includes(c)} onChange={(e) => run(() => api.setCategoryEnabled(profile.id, c, e.target.checked))} />
                  {c}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="mb-4">
            <legend className="font-bold">Games {profile.nickname} can play</legend>
            <div className="grid gap-1 sm:grid-cols-2">
              {games.map((g) => (
                <label key={g.id} className="flex min-h-11 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={!data.disabled.includes(g.id) && !data.disabledCategories.includes(g.category)}
                    disabled={data.disabledCategories.includes(g.category)}
                    onChange={(e) => run(() => api.setGameEnabled(profile.id, g.id, e.target.checked))}
                  />
                  {g.title}
                </label>
              ))}
            </div>
          </fieldset>
        </>
      )}
      <Button onClick={onDone}>Done</Button>
    </Card>
  );
}
