import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Alert, Button, Card, Field } from "../components/ui";
import { api, errorMessage, type Profile, type Rewards } from "../lib/api";
import { badgeLabel } from "../lib/badges";

/** Where a parent sets up family rewards and settles what a child has asked for. */
export function ChildRewards({ profile, onDone }: { profile: Profile; onDone: () => void }) {
  const client = useQueryClient();
  const [failure, setFailure] = useState<string>();
  const key = ["child-rewards", profile.id];
  const { data, error } = useQuery({ queryKey: key, queryFn: () => api.childRewards(profile.id) });

  async function run(action: () => Promise<Rewards>) {
    setFailure(undefined);
    try {
      client.setQueryData(key, await action());
      return true;
    } catch (e) {
      setFailure(errorMessage(e));
      return false;
    }
  }

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const added = await run(() => api.addReward(profile.id, String(values.get("title")), Number(values.get("cost"))));
    if (added) form.reset();
  }

  const waiting = data?.claims.filter((c) => c.status === "waiting") ?? [];

  return (
    <Card title={`${profile.nickname}'s rewards`} wide mascot="🎁">
      {(failure || error) && <Alert>{failure ?? errorMessage(error)}</Alert>}
      {data && <p className="mb-3">{data.balance} points to spend.</p>}
      <p className="mb-4 flex flex-wrap gap-2 text-sm">
        {data?.badges.filter((b) => b.earned).map((b) => (
          <span key={b.id} className="rounded-full bg-amber-100 px-3 py-1">{badgeLabel(b.id)}</span>
        ))}
      </p>

      {waiting.length > 0 && (
        <section aria-label="Waiting for you" className="mb-4">
          <h2 className="font-bold">Waiting for you</h2>
          {waiting.map((c) => (
            <p key={c.id} className="flex items-center gap-3">
              <span className="grow">{c.title} ({c.cost} points)</span>
              <Button variant="link" onClick={() => run(() => api.resolveClaim(profile.id, c.id, true))}>Given</Button>
              <Button variant="link" onClick={() => run(() => api.resolveClaim(profile.id, c.id, false))}>Return points</Button>
            </p>
          ))}
        </section>
      )}

      <section aria-label="Rewards on offer" className="mb-4">
        <h2 className="font-bold">Rewards on offer</h2>
        {data?.rewards.length === 0 && <p className="text-sm text-slate-600">None yet.</p>}
        {data?.rewards.map((r) => (
          <p key={r.id} className="flex items-center gap-3">
            <span className="grow">{r.title} ({r.cost} points)</span>
            <Button variant="link" aria-label={`Remove ${r.title}`} onClick={() => run(() => api.removeReward(profile.id, r.id))}>
              Remove
            </Button>
          </p>
        ))}
      </section>

      <form onSubmit={add} className="mb-4">
        <Field label="New reward" name="title" maxLength={60} required placeholder="Choose the bedtime story" />
        <Field label="Cost in points" name="cost" type="number" min={10} max={10000} defaultValue={100} required />
        <Button type="submit">Add reward</Button>
      </form>
      <Button variant="link" onClick={onDone}>Done</Button>
    </Card>
  );
}
