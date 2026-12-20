import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { setLevels } from "../lib/sound";
import { useApp, type Screen } from "../lib/store";
import { Button, Card } from "./ui";

const TICK_MS = 10_000;
/** A round in progress may be finished after the limit, but not for ever. It stays saved. */
const GRACE_MS = 10 * 60_000;
const childScreens: Screen[] = ["hub", "game", "achievements"];

export const utcOffset = () => -new Date().getTimezoneOffset();

/** Around every child screen: screen time, gentle warnings, age-sized text and volumes. */
export function ChildSession() {
  const { screen, child, gameId, play, midRound, go } = useApp();
  const active = !!child && childScreens.includes(screen);
  const timeUp = active && play?.remainingSeconds === 0;
  const [graceOver, setGraceOver] = useState(false);
  const blocked = timeUp && (!midRound || graceOver);
  const current = useRef<string | null>(null);
  current.current = screen === "game" ? gameId : null;

  useEffect(() => {
    document.documentElement.dataset.band = active ? child.profile.ageGroup : "";
    const settings = active ? child.settings : undefined;
    setLevels(settings?.sound ?? 0, settings?.music ?? 0);
  }, [active, child]);

  useEffect(() => {
    if (!active) useApp.setState({ play: null });
  }, [active]);

  useEffect(() => {
    if (!active || blocked) return;
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      // A missed tick only means a few seconds go uncounted; it must never interrupt play.
      api
        .playTick(current.current, utcOffset())
        ?.then((status) => status && useApp.setState({ play: status }))
        .catch(() => {});
    };
    tick();
    const id = setInterval(tick, TICK_MS);
    return () => clearInterval(id);
  }, [active, blocked, child?.profile.id]);

  useEffect(() => {
    if (!timeUp) return setGraceOver(false);
    const id = setTimeout(() => setGraceOver(true), GRACE_MS);
    return () => clearTimeout(id);
  }, [timeUp]);

  if (!active) return null;
  if (blocked) {
    return (
      <div role="dialog" aria-label="Time for a break" className="fixed inset-0 z-50 overflow-auto bg-indigo-50">
        <Card title="Great playing today!" mascot="🌙">
          <p className="mb-4 text-lg">It is time for a break. Your games are saved for next time.</p>
          <Button onClick={() => go("profiles")}>Goodbye</Button>
          <p className="mt-3 text-center">
            <Button variant="link" onClick={() => go("pinEntry")}>Grown-ups</Button>
          </p>
        </Card>
      </div>
    );
  }
  const left = play?.remainingSeconds;
  if (left === null || left === undefined || left > 300) return null;
  return (
    <p role="status" className="fixed top-3 left-1/2 -translate-x-1/2 rounded-full bg-amber-200 px-4 py-2 font-medium">
      {left === 0 ? "Finish this one, then it's break time." : left <= 60 ? "⏳ One more minute." : "⏳ About five minutes left."}
    </p>
  );
}
