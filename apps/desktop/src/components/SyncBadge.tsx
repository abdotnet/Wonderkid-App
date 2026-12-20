import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type SyncState } from "../lib/api";
import { Button } from "./ui";

const labels: Record<SyncState, string> = {
  disabled: "",
  pending: "Waiting to sync",
  offline: "Offline. Your changes are saved and will sync later.",
  synced: "Synced",
  conflict: "Sync needs you: sign out, then sign in with your cloud password while online.",
  error: "Sync failed. It will try again automatically.",
};

export function SyncBadge() {
  const client = useQueryClient();
  const { data } = useQuery({
    queryKey: ["sync"],
    queryFn: api.syncStatus,
    refetchInterval: 5000,
  });

  async function syncNow() {
    client.setQueryData(["sync"], await api.syncNow());
  }

  // Without a cloud there is nothing for the grown-up to do, so say nothing.
  if (!data || data.state === "disabled") return null;
  return (
    <section aria-label="Sync status" className="mb-6 rounded-xl bg-slate-100 p-3 text-sm">
      <p role="status">{labels[data.state]}</p>
      {data.pending > 0 && <p>Changes waiting to upload: {data.pending}</p>}
      {data.failed > 0 && <p>Changes the cloud could not accept: {data.failed}. They are safe on this computer.</p>}
      {data.lastSyncedAt && (
        <p className="text-slate-600">Last synced {new Date(data.lastSyncedAt * 1000).toLocaleString()}</p>
      )}
      <Button variant="link" onClick={syncNow}>Sync now</Button>
    </section>
  );
}
