import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Avatar } from "../components/Avatar";
import { Alert, Button, Card } from "../components/ui";
import { api, errorMessage, type Rewards, type ShopItem } from "../lib/api";
import { badges } from "../lib/badges";
import { useApp } from "../lib/store";

export function Achievements() {
  const { child, go } = useApp();
  const client = useQueryClient();
  const [failure, setFailure] = useState<string>();
  // One id per claim until it succeeds, so retrying never spends twice.
  const claimIds = useRef(new Map<string, string>());
  const id = child?.profile.id;
  const { data, error } = useQuery({ queryKey: ["rewards", id], queryFn: api.rewards, enabled: !!id });
  if (!child) return null;
  const { profile } = child;

  async function run(action: () => Promise<void>) {
    setFailure(undefined);
    try {
      await action();
    } catch (e) {
      setFailure(errorMessage(e));
    }
  }

  function updated(rewards: Rewards) {
    client.setQueryData(["rewards", id], rewards);
    useApp.setState({ child: { ...useApp.getState().child!, balance: rewards.balance } });
  }

  const wear = (item: string) => run(async () => useApp.setState({ child: await api.equipItem(item) }));
  const buy = (item: string) => run(async () => updated(await api.buyItem(item)));
  const claim = (reward: string) =>
    run(async () => {
      const claimId = claimIds.current.get(reward) ?? crypto.randomUUID();
      claimIds.current.set(reward, claimId);
      updated(await api.claimReward(reward, claimId));
      claimIds.current.delete(reward);
    });

  const balance = data?.balance ?? child.balance;
  const worn = (item: ShopItem) => (item.kind === "avatar" ? profile.avatar : profile.frame) === item.id;

  return (
    <Card title="Achievements" wide mascot="🏆">
      {(failure || error) && <Alert>{failure ?? errorMessage(error)}</Alert>}
      <div className="mb-5 flex items-center gap-4">
        <Avatar id={profile.avatar} frame={profile.frame} size={72} />
        <p>
          <strong className="block text-xl">{balance} points to spend</strong>
          <span className="text-sm text-slate-600">{child.points} earned altogether</span>
        </p>
      </div>

      <section aria-label="Badges" className="mb-5">
        <h2 className="mb-2 font-bold">Badges</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {data?.badges.map((b) => (
            <li key={b.id} className={`rounded-xl p-3 ${b.earned ? "bg-amber-100" : "bg-slate-100"}`}>
              <strong className="block">
                <span aria-hidden>{b.earned ? badges[b.id]?.icon : "🔒"}</span> {badges[b.id]?.title ?? b.id}
              </strong>
              <span className="text-sm">
                {b.earned ? "Unlocked" : `${badges[b.id]?.how} (${b.current} of ${b.target})`}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Avatars and frames" className="mb-5">
        <h2 className="mb-2 font-bold">Avatars and frames</h2>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {data?.shop.map((item) => (
            <li key={item.id} className="flex flex-col items-center gap-1 rounded-xl bg-slate-100 p-3">
              <Avatar
                id={item.kind === "avatar" ? item.id : profile.avatar}
                frame={item.kind === "frame" ? item.id : null}
                size={64}
              />
              <span className="text-sm capitalize">{item.id} {item.kind}</span>
              {item.owned ? (
                worn(item) ? (
                  <span className="text-sm font-bold">Wearing</span>
                ) : (
                  <Button variant="link" aria-label={`Wear ${item.id}`} onClick={() => wear(item.id)}>Wear</Button>
                )
              ) : (
                <Button variant="link" aria-label={`Unlock ${item.id}`} disabled={balance < item.price} onClick={() => buy(item.id)}>
                  Unlock: {item.price}
                </Button>
              )}
            </li>
          ))}
        </ul>
        {profile.frame && <Button variant="link" onClick={() => wear("none")}>Take the frame off</Button>}
      </section>

      {!!data?.rewards.length && (
        <section aria-label="Family rewards" className="mb-5">
          <h2 className="mb-2 font-bold">Family rewards</h2>
          <ul className="space-y-2">
            {data.rewards.map((r) => (
              <li key={r.id} className="flex items-center gap-3 rounded-xl bg-green-50 p-3">
                <span className="grow">{r.title}</span>
                <span className="text-sm">{r.cost} points</span>
                <Button variant="link" aria-label={`Ask for ${r.title}`} disabled={balance < r.cost} onClick={() => claim(r.id)}>
                  Ask for it
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!!data?.claims.length && (
        <ul aria-label="Rewards asked for" className="mb-5 text-sm">
          {data.claims.map((c) => (
            <li key={c.id}>
              {c.title}: {{ waiting: "waiting for a grown-up", given: "enjoy!", returned: "points given back" }[c.status]}
            </li>
          ))}
        </ul>
      )}

      <Button onClick={() => go("hub")}>Back to games</Button>
    </Card>
  );
}
