import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Avatar } from "../components/Avatar";
import { Privacy } from "../components/Privacy";
import { SyncBadge } from "../components/SyncBadge";
import { Alert, Button, Card } from "../components/ui";
import { ageGroupLabels } from "../lib/ages";
import { api, errorMessage, type Profile } from "../lib/api";
import { useApp } from "../lib/store";
import { ChildControls } from "./ChildControls";
import { ChildReport } from "./ChildReport";
import { ChildRewards } from "./ChildRewards";
import { ProfileForm } from "./ProfileForm";

type Editing = { mode: "new" } | { mode: "edit" | "delete" | "report" | "rewards" | "controls"; profile: Profile } | null;

export function Parent() {
  const { account, go } = useApp();
  const client = useQueryClient();
  // Set when the grown-up came here to add a child; saving then returns to the children.
  const [adding] = useState(() => useApp.getState().addingChild);
  const [editing, setEditing] = useState<Editing>(adding ? { mode: "new" } : null);
  useEffect(() => useApp.setState({ addingChild: false }), []);
  const [failure, setFailure] = useState<string>();
  const profiles = useQuery({ queryKey: ["profiles"], queryFn: api.listProfiles });

  async function run(action: () => Promise<void>) {
    setFailure(undefined);
    try {
      await action();
    } catch (error) {
      setFailure(errorMessage(error));
    }
  }

  async function done() {
    setEditing(null);
    await client.invalidateQueries({ queryKey: ["profiles"] });
  }

  const remove = (id: string) =>
    run(async () => {
      await api.deleteProfile(id);
      await done();
    });

  const leave = () =>
    run(async () => {
      await api.lockParent();
      go("profiles");
    });

  async function saved() {
    const first = adding && editing?.mode === "new" && !profiles.data?.length;
    await done();
    if (first) await leave();
  }

  if (editing?.mode === "new" || editing?.mode === "edit") {
    return (
      <Card title={editing.mode === "new" ? "Add a child" : "Edit profile"} mascot="🐣">
        <ProfileForm
          profile={editing.mode === "edit" ? editing.profile : undefined}
          onDone={saved}
          onCancel={() => setEditing(null)}
        />
      </Card>
    );
  }

  if (editing?.mode === "report") {
    return <ChildReport profile={editing.profile} onDone={() => setEditing(null)} />;
  }

  if (editing?.mode === "controls") {
    return <ChildControls profile={editing.profile} onDone={() => setEditing(null)} />;
  }

  if (editing?.mode === "rewards") {
    return <ChildRewards profile={editing.profile} onDone={() => setEditing(null)} />;
  }

  return (
    <Card title={`Hello, ${account?.name}`} mascot="🏡" wide>
      {failure && <Alert>{failure}</Alert>}
      <SyncBadge />
      <ul className="mb-4 space-y-2">
        {profiles.data?.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-slate-100 p-3">
            <Avatar id={p.avatar} frame={p.frame} size={48} />
            <span className="grow">
              <strong className="block">{p.nickname}</strong>
              <span className="text-sm text-slate-600">{p.age} years old · {ageGroupLabels[p.ageGroup]}</span>
            </span>
            {editing?.mode === "delete" && editing.profile.id === p.id ? (
              <span role="alertdialog" aria-label={`Delete ${p.nickname}?`} className="text-sm">
                Delete {p.nickname} and all their progress?{" "}
                <Button variant="link" onClick={() => remove(p.id)}>Yes, delete</Button>{" "}
                <Button variant="link" onClick={() => setEditing(null)}>Keep</Button>
              </span>
            ) : (
              <span className="flex flex-wrap justify-end gap-2">
                <Button variant="link" aria-label={`Learning for ${p.nickname}`} onClick={() => setEditing({ mode: "report", profile: p })}>Learning</Button>
                <Button variant="link" aria-label={`Controls for ${p.nickname}`} onClick={() => setEditing({ mode: "controls", profile: p })}>Controls</Button>
                <Button variant="link" aria-label={`Rewards for ${p.nickname}`} onClick={() => setEditing({ mode: "rewards", profile: p })}>Rewards</Button>
                <Button variant="link" aria-label={`Edit ${p.nickname}`} onClick={() => setEditing({ mode: "edit", profile: p })}>Edit</Button>
                <Button variant="link" aria-label={`Delete ${p.nickname}`} onClick={() => setEditing({ mode: "delete", profile: p })}>Delete</Button>
              </span>
            )}
          </li>
        ))}
      </ul>
      <Button onClick={() => setEditing({ mode: "new" })}>Add a child</Button>
      <div className="mt-4">
        <Button variant="link" onClick={leave}>Back to the children</Button>
      </div>
      <Privacy />
    </Card>
  );
}
