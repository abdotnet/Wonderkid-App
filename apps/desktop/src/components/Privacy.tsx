import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { api, errorMessage } from "../lib/api";
import { useApp } from "../lib/store";
import { Alert, Button, Field } from "./ui";

/** Cloud-sharing consent and deleting the account. */
export function Privacy() {
  const client = useQueryClient();
  const start = useApp((s) => s.start);
  const [deleting, setDeleting] = useState(false);
  const [failure, setFailure] = useState<string>();
  const sharing = useQuery({ queryKey: ["sharing"], queryFn: api.sharing });

  async function run(action: () => Promise<void>) {
    setFailure(undefined);
    try {
      await action();
    } catch (error) {
      setFailure(errorMessage(error));
    }
  }

  const share = (value: boolean) =>
    run(async () => {
      await api.setSharing(value);
      client.setQueryData(["sharing"], value);
    });

  function remove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password"));
    run(async () => {
      await api.deleteAccount(password);
      client.removeQueries();
      start(await api.bootstrap());
    });
  }

  return (
    <section aria-label="Privacy" className="mt-6 border-t border-slate-200 pt-4">
      <h2 className="font-bold">Privacy</h2>
      {failure && <Alert>{failure}</Alert>}
      <label className="my-2 flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={sharing.data ?? false} disabled={sharing.data === undefined} onChange={(e) => share(e.target.checked)} />
        <span>
          Upload my children&apos;s nicknames, ages, avatars and results to my cloud account. Off by
          default; games work the same either way. Turning it off asks the cloud to erase them.
        </span>
      </label>
      {deleting ? (
        <form onSubmit={remove} aria-label="Delete account">
          <p className="mb-2 text-sm">
            This erases your account and every child&apos;s progress from this computer. The cloud copy
            is removed when the computer is next online. A cloud account this computer is not linked
            to is left as it is. It cannot be undone.
          </p>
          <Field label="Your account password" name="password" type="password" required autoComplete="current-password" />
          <div className="flex gap-4">
            <button type="submit" className="min-h-11 rounded-xl bg-rose-700 px-4 py-2 font-semibold text-white">Delete everything</button>
            <Button variant="link" onClick={() => setDeleting(false)}>Keep my account</Button>
          </div>
        </form>
      ) : (
        <Button variant="link" onClick={() => setDeleting(true)}>Delete my account and data</Button>
      )}
    </section>
  );
}
