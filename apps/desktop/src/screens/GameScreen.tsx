import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Button, Card } from "../components/ui";
import { seeded } from "../games/random";
import { games } from "../games/registry";
import type { Challenge, GameManifest } from "../games/types";
import { api, errorMessage, type Answer, type Child } from "../lib/api";
import { badgeLabel } from "../lib/badges";
import { play, speak } from "../lib/sound";
import { useApp } from "../lib/store";
import type { Question } from "../content/types";

/** Everything needed to rebuild a round exactly; this is what is autosaved. */
export interface Round {
  v: 1;
  /** The round is rewarded once per id, however often its result is sent. */
  id: string;
  level: number;
  seed: number;
  focus: string[];
  index: number;
  answers: Answer[];
}

export function challengesFor(
  game: GameManifest,
  round: Round,
  band: Child["profile"]["ageGroup"],
  bank: Question[] = [],
): Challenge[] {
  return game.make({ band, level: round.level, focus: round.focus, random: seeded(round.seed), bank });
}

export function restoreRound(saved: string | null): Round | null {
  try {
    const r = JSON.parse(saved ?? "") as Round;
    const usable =
      r.v === 1 &&
      Number.isInteger(r.level) && r.level >= 1 && r.level <= 5 &&
      Number.isInteger(r.seed) &&
      Array.isArray(r.focus) &&
      Number.isInteger(r.index) && r.index >= 0 &&
      Array.isArray(r.answers) && r.answers.length === r.index;
    return usable ? { ...r, id: typeof r.id === "string" ? r.id : crypto.randomUUID() } : null;
  } catch {
    return null;
  }
}

const encouragement = ["Good try! Have another go.", "Nearly! Look again.", "You're learning. Try once more.", "Keep going, you can do it!"];
const praise = ["Brilliant!", "Well done!", "You got it!", "Super thinking!"];

function Timer() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);
  // Counts up only: time never runs out.
  return <span aria-label="Time played">⏱ {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span>;
}

function Play({ game, challenge, onDone }: { game: GameManifest; challenge: Challenge; onDone: (a: Answer) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const [mistakes, setMistakes] = useState(0);
  const [askedForHint, setAskedForHint] = useState(false);
  const [solved, setSolved] = useState<{ clean: boolean } | null>(null);
  const [failure, setFailure] = useState<string>();

  useEffect(() => {
    let board: { destroy: () => void } | undefined;
    let cancelled = false;
    import("../games/board").then(
      ({ mountBoard }) => {
        if (cancelled || !container.current) return;
        board = mountBoard(container.current, challenge, {
          wrong: () => {
            play("wrong");
            setMistakes((m) => m + 1);
          },
          solved: (clean) => {
            play("right");
            setSolved({ clean });
          },
        });
      },
      (e) => setFailure(errorMessage(e)),
    );
    return () => {
      cancelled = true;
      board?.destroy();
    };
  }, [challenge]);

  // A struggling child is offered help without having to ask.
  const showHint = !solved && (askedForHint || mistakes >= 1);
  const passage = challenge.kind === "choose" ? challenge.passage : undefined;
  const done = (clean: boolean) =>
    onDone({ topic: challenge.topic, correct: mistakes === 0 && clean, hintUsed: askedForHint });

  return (
    <>
      {failure && <Alert>{failure}</Alert>}
      <div className="mb-3 rounded-3xl border-4 border-amber-300 bg-amber-50 px-4 py-3 text-center shadow-md">
      {passage && <p className="mb-3 rounded-2xl bg-white p-3 text-left text-lg leading-relaxed">{passage}</p>}
      <p className="playful mb-2 text-2xl font-bold text-indigo-950">{challenge.prompt}</p>
      <div className="flex justify-center gap-3">
        {typeof window.speechSynthesis !== "undefined" && (
          <Button variant="link" onClick={() => speak([passage, challenge.prompt].filter(Boolean).join(". "))}>
            🔊 Read to me
          </Button>
        )}
        {!solved && <Button variant="link" onClick={() => setAskedForHint(true)}>💡 Hint</Button>}
      </div>
      </div>
      <div
        ref={container}
        data-testid="board"
        tabIndex={0}
        role="application"
        aria-label="Game board. Use the arrow keys to choose and Enter to select."
        className="mx-auto aspect-[5/3] w-full max-w-[max(30rem,calc((100vh-25rem)*5/3))] overflow-hidden rounded-3xl border-4 border-indigo-200"
      />
      <div role="status" className="my-3 min-h-12">
        {solved ? (
          <p className="rounded-xl bg-green-100 p-3">
            <strong>{praise[mistakes % praise.length]}</strong> {challenge.explanation}
          </p>
        ) : (
          <>
            {mistakes > 0 && <p className="font-bold">{encouragement[(mistakes - 1) % encouragement.length]}</p>}
            {showHint && <p>Hint: {challenge.hint}</p>}
            {mistakes >= 2 && <p>{challenge.explanation}</p>}
          </>
        )}
      </div>
      {challenge.kind === "paint" && <Button onClick={() => done(true)}>Finished</Button>}
      {solved && challenge.kind !== "paint" && <Button onClick={() => done(solved.clean)}>Next</Button>}
      <p className="sr-only">{game.title} activity</p>
    </>
  );
}

export function GameScreen() {
  const { child, gameId, go, playAs } = useApp();
  const timeUp = useApp((s) => s.play?.remainingSeconds === 0);
  const game = games.find((g) => g.id === gameId);
  const progress = child?.levels[gameId ?? ""];
  const [level, setLevel] = useState(progress?.level ?? 1);
  const [round, setRound] = useState<Round | null>(null);
  const [result, setResult] = useState<{ stars: number; nextLevel: number; newBadges: string[] } | null>(null);
  const [unsaved, setUnsaved] = useState<Round | null>(null);
  const [failure, setFailure] = useState<string>();
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const [bank, setBank] = useState<Question[]>([]);

  const band = child?.profile.ageGroup;
  const challenges = useMemo(
    () => (game && round && band ? challengesFor(game, round, band, bank) : []),
    // Rebuilt only for a new round, not as answers accumulate.
    [game, round?.seed, round?.level, band, bank],
  );

  const open = !!(round || unsaved || result);
  useEffect(() => {
    useApp.setState({ midRound: open });
    return () => useApp.setState({ midRound: false });
  }, [open]);

  if (!game || !child) return null;
  const profileId = child.profile.id;

  // Saves and the final result are applied in order.
  const queue = (action: () => Promise<unknown>) => {
    saving.current = saving.current.then(action).catch((e) => setFailure(errorMessage(e)));
  };

  // The game still works with its built-in questions if the bank cannot be read.
  async function loadBank() {
    const found = game!.subjects ? await api.questionBank(game!.subjects).catch(() => null) : null;
    setBank(found ?? []);
    return found ?? [];
  }

  async function start(chosen: number) {
    setResult(null);
    setUnsaved(null);
    setFailure(undefined);
    await loadBank();
    const seed = Math.floor(Math.random() * 2 ** 31);
    setRound({ v: 1, id: crypto.randomUUID(), level: chosen, seed, focus: child!.weakTopics, index: 0, answers: [] });
  }

  async function resume() {
    setFailure(undefined);
    try {
      const saved = restoreRound(await api.gameState(game!.id));
      const questions = await loadBank();
      if (!saved) start(level);
      // Finished, but closed before the result was recorded.
      else if (saved.index >= challengesFor(game!, saved, band!, questions).length) finish(saved);
      else setRound(saved);
    } catch (error) {
      setFailure(errorMessage(error));
    }
  }

  // The completed round is checkpointed first, so a crash or failure here loses nothing.
  function finish(done: Round) {
    setUnsaved(done);
    queue(async () => {
      await api.saveGameState(game!.id, JSON.stringify(done));
      const finished = await api.finishGame(game!.id, done.id, done.level, done.answers);
      useApp.setState({ child: finished.child });
      setUnsaved(null);
      setFailure(undefined);
      setLevel(finished.nextLevel);
      setResult(finished);
      play("win");
    });
  }

  function answered(answer: Answer) {
    const next = { ...round!, index: round!.index + 1, answers: [...round!.answers, answer] };
    if (next.index < challenges.length) {
      setRound(next);
      queue(() => api.saveGameState(game!.id, JSON.stringify(next)));
      return;
    }
    setRound(null);
    finish(next);
  }

  async function back() {
    await saving.current;
    try {
      // Refreshes which games can be resumed.
      playAs(await api.selectProfile(profileId));
    } catch {
      go("profiles");
    }
  }

  const canResume = child.resumable.includes(game.id);
  const current = round ? challenges[round.index] : undefined;
  const unlocked = child.levels[game.id]?.unlocked ?? 1;

  return (
    <Card title={game.title} wide back={{ label: "Back to games", onClick: back }} mascot={game.icon}>
      {failure && <Alert>{failure}</Alert>}

      {round && current ? (
        <>
          <p className="playful mb-2 flex justify-between rounded-full bg-indigo-50 px-5 py-1 font-bold text-indigo-900">
            <span>Level {round.level}</span>
            <span>
              {round.index + 1} of {challenges.length}
            </span>
            <span>Score {round.answers.filter((a) => a.correct && !a.hintUsed).length}</span>
            <Timer />
          </p>
          <Play key={`${round.seed}-${round.index}`} game={game} challenge={current} onDone={answered} />
        </>
      ) : unsaved ? (
        <div className="text-center">
          <p className="mb-4">{failure ? "Your result is not saved yet." : "Saving your result…"}</p>
          {failure && <Button onClick={() => finish(unsaved)}>Try saving again</Button>}
        </div>
      ) : result ? (
        <div className="text-center">
          <p className="mb-4 text-4xl" role="status" aria-label={`You earned ${result.stars} stars`}>
            {"⭐".repeat(result.stars)}
          </p>
          <p className="mb-4 font-bold">Well done! Next: level {result.nextLevel}.</p>
          {result.newBadges.map((b) => (
            <p key={b} className="mb-3 rounded-xl bg-amber-100 p-3 font-bold">New badge: {badgeLabel(b)}</p>
          ))}
          {timeUp ? (
            <p>That was your last one for today.</p>
          ) : (
            <Button onClick={() => start(result.nextLevel)}>Keep going</Button>
          )}
        </div>
      ) : (
        <>
          <p className="mb-2">{game.description}</p>
          {typeof window.speechSynthesis !== "undefined" && (
            <p className="mb-2">
              <Button variant="link" onClick={() => speak([game.description, ...game.instructions].join(". "))}>
                🔊 Read to me
              </Button>
            </p>
          )}
          <ol className="mb-3 list-decimal pl-5">
            {game.instructions.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
          <fieldset className="mb-4">
            <legend className="text-sm font-medium">Level</legend>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  disabled={n > unlocked}
                  aria-pressed={n === level}
                  onClick={() => setLevel(n)}
                  className="size-11 rounded-full bg-indigo-100 font-bold aria-pressed:bg-indigo-600 aria-pressed:text-white disabled:opacity-40"
                >
                  {n}
                </button>
              ))}
            </div>
          </fieldset>
          {canResume && (
            <Button onClick={resume}>
              <span aria-hidden>⏯</span>Keep playing
            </Button>
          )}
          <div className="mt-3">
            <Button onClick={() => start(level)}>
              <span aria-hidden>▶</span>
              {canResume ? "Start again" : "Play"}
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}
