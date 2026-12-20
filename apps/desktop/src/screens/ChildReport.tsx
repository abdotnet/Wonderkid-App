import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, Button, Card } from "../components/ui";
import { games } from "../games/registry";
import { api, errorMessage, type Profile, type TopicScore } from "../lib/api";

const percent = (s: { correct: number; total: number }) => Math.round((s.correct / s.total) * 100);
const minutes = (seconds: number) => Math.ceil(seconds / 60);
const weekday = (day: number) =>
  new Date(day * 86_400_000).toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" });
const name = (topic: string) => topic.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());

function Topics({ heading, topics, empty }: { heading: string; topics: TopicScore[]; empty: string }) {
  return (
    <section aria-label={heading} className="mb-4">
      <h2 className="font-bold">{heading}</h2>
      {topics.length === 0 && <p className="text-sm text-slate-600">{empty}</p>}
      <ul className="text-sm">
        {topics.map((t) => (
          <li key={t.topic}>
            {name(t.topic)}: {percent(t)}% ({t.correct} of {t.total} without help)
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ChildReport({ profile, onDone }: { profile: Profile; onDone: () => void }) {
  const [failure, setFailure] = useState<string>();
  const [saved, setSaved] = useState<string>();
  const report = useQuery({ queryKey: ["report", profile.id], queryFn: () => api.learningReport(profile.id) });

  async function save(format: "pdf" | "csv") {
    setFailure(undefined);
    try {
      setSaved(await api.exportReport(profile.id, format));
    } catch (error) {
      setFailure(errorMessage(error));
    }
  }

  // A topic needs a few attempts before it says anything.
  const known = report.data?.topics.filter((t) => t.total >= 3) ?? [];

  return (
    <Card title={`${profile.nickname}'s learning`} wide mascot="📈">
      {failure && <Alert>{failure}</Alert>}
      {report.error && <Alert>{errorMessage(report.error)}</Alert>}
      <Topics heading="Strengths" topics={known.filter((t) => percent(t) >= 80)} empty="Not enough play yet." />
      <Topics heading="Needs practice" topics={known.filter((t) => percent(t) < 60)} empty="Nothing stands out." />

      <section aria-label="Progress over time" className="mb-4">
        <h2 className="font-bold">Progress over time</h2>
        {report.data?.weeks.map((w) => (
          <p key={w.start} className="flex items-center gap-2 text-sm">
            <span className="w-28">{new Date(w.start * 1000).toLocaleDateString()}</span>
            <meter className="grow" min={0} max={100} value={percent(w)} aria-label={`${percent(w)}%`} />
            <span className="w-28">
              {percent(w)}% of {w.total}
            </span>
          </p>
        ))}
        {report.data?.weeks.length === 0 && <p className="text-sm text-slate-600">Nothing yet.</p>}
      </section>

      <section aria-label="Time spent" className="mb-4">
        <h2 className="font-bold">Time spent</h2>
        {report.data?.games.length === 0 && <p className="text-sm text-slate-600">Nothing yet.</p>}
        <ul className="text-sm">
          {report.data?.games.map((g) => (
            <li key={g.gameId}>
              {games.find((x) => x.id === g.gameId)?.title ?? "Choosing games"}: {minutes(g.seconds)} min, {g.rounds} rounds
            </li>
          ))}
        </ul>
        {!!report.data?.days.length && (
          <p className="mt-2 text-sm text-slate-600">
            {report.data.days.map((d) => `${weekday(d.day)} ${minutes(d.seconds)} min`).join(" · ")}
          </p>
        )}
      </section>

      <p className="mb-4 flex gap-4">
        <Button variant="link" onClick={() => save("pdf")}>Export PDF</Button>
        <Button variant="link" onClick={() => save("csv")}>Export CSV</Button>
      </p>
      {saved && <p role="status" className="mb-4 text-sm break-all">Saved to {saved}</p>}
      <Button onClick={onDone}>Done</Button>
    </Card>
  );
}
