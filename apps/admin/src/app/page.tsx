"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { call, Failed, type AdminUser, type Audit, type Count, type Dashboard, type Game, type Installation, type Me, type Report } from "./api";

const when = (value: string | null) => (value ? new Date(value).toLocaleString() : "never");
const download = "button inline-block mr-2";

function Login({ onDone }: { onDone: (me: Me) => void }) {
  const [failure, setFailure] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      onDone(await call<Me>("login", "POST", { email: form.get("email"), password: form.get("password") }));
    } catch (error) {
      setFailure((error as Error).message);
    }
  }
  return (
    <form onSubmit={submit} className="mx-auto mt-24 flex max-w-sm flex-col gap-3 rounded-xl bg-white p-6 shadow">
      <h1 className="text-xl font-bold">WonderKid Games admin</h1>
      {failure && <p role="alert" className="text-sm text-rose-700">{failure}</p>}
      <label className="flex flex-col text-sm">Email<input name="email" type="email" required autoComplete="username" /></label>
      <label className="flex flex-col text-sm">Password<input name="password" type="password" required autoComplete="current-password" /></label>
      <button>Sign in</button>
    </form>
  );
}

function Table({ title, head, rows, empty = "Nothing yet." }: { title: string; head: string[]; rows: (string | number | React.ReactNode)[][]; empty?: string }) {
  return (
    <section aria-label={title}>
      <h2>{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-500">{empty}</p>
      ) : (
        <table>
          <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody>
        </table>
      )}
    </section>
  );
}

/** A list of counts with a bar showing each one's size. */
function Bars({ title, items }: { title: string; items: Count[] }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <Table
      title={title}
      head={["Name", "Count", ""]}
      rows={items.map((i) => [i.name, i.value, <meter key="m" className="w-48" min={0} max={max} value={i.value} aria-label={`${i.value}`} />])}
    />
  );
}

function Home({ me, onSignedOut }: { me: Me; onSignedOut: () => void }) {
  const manager = me.role === "manager";
  const [data, setData] = useState<Dashboard>();
  const [installations, setInstallations] = useState<Installation[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [audit, setAudit] = useState<Audit[]>([]);
  const [staleOnly, setStaleOnly] = useState(false);
  const [page, setPage] = useState(0);
  const [failure, setFailure] = useState("");

  const run = useCallback(
    async (action: () => Promise<void>) => {
      try {
        await action();
        setFailure("");
      } catch (error) {
        if (error instanceof Failed && error.status === 401) onSignedOut();
        else setFailure((error as Error).message);
      }
    },
    [onSignedOut],
  );

  const refresh = useCallback(
    () =>
      run(async () => {
        setData(await call<Dashboard>("dashboard"));
        setInstallations(await call<Installation[]>(`installations?page=${page}&stale=${staleOnly}`));
        setGames(await call<Game[]>("games"));
        setReports(await call<Report[]>("reports"));
        if (manager) {
          setUsers(await call<AdminUser[]>("users"));
          setAudit(await call<Audit[]>("audit"));
        }
      }),
    [run, page, staleOnly, manager],
  );

  useEffect(() => {
    refresh();
    // Online status goes out of date quickly.
    const id = setInterval(refresh, 30_000);
    return () => clearInterval(id);
  }, [refresh]);

  const change = (path: string, method: string, body?: unknown) =>
    run(async () => {
      await call(path, method, body);
      await refresh();
    });

  async function addUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    await change("users", "POST", values);
    form.reset();
  }

  const tiles: [string, string | number][] = data
    ? [
        ["Parent accounts", data.accounts],
        ["Installations", data.installations],
        ["Online now", data.online],
        ["Not seen for 7 days", data.stale],
        ["Child profiles", data.childProfiles],
        ["Active today", data.dailyActive],
        ["Active this week", data.weeklyActive],
        ["Active this month", data.monthlyActive],
        ["Average session", `${Math.round(data.averageSessionSeconds / 60)} min`],
      ]
    : [];

  return (
    <main className="mx-auto max-w-5xl p-6">
      <header className="mb-6 flex items-center gap-4">
        <h1 className="grow text-2xl font-bold">WonderKid Games admin</h1>
        <span className="text-sm">{me.email} ({me.role})</span>
        <button onClick={() => run(async () => { await call("logout", "POST"); onSignedOut(); })}>Sign out</button>
      </header>
      {failure && <p role="alert" className="mb-4 rounded bg-amber-100 p-3">{failure}</p>}

      <ul className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {tiles.map(([label, value]) => (
          <li key={label} className="rounded-xl bg-white p-4 shadow">
            <span className="block text-2xl font-bold">{value}</span>
            <span className="text-sm text-slate-600">{label}</span>
          </li>
        ))}
      </ul>
      <p className="mb-6 text-sm text-slate-600">
        Figures cover computers that have synced. Offline computers report late, so recent days can rise.
        Activity comes only from families who turned sharing on. Active users are child profiles.
      </p>
      <p className="mb-6">
        <a className={download} href="/api/admin/export/metrics.csv">Export figures (CSV)</a>
        <a className={download} href="/api/admin/export/installations.csv">Export installations (CSV)</a>
      </p>

      {data && (
        <>
          <Bars title="New parent accounts, last 30 days" items={data.registrations} />
          <Bars title="New installations, last 30 days" items={data.newInstallations} />
          <Bars title="Popular games, rounds in 30 days" items={data.games} />
          <Bars title="App versions" items={data.versions} />
          <Table
            title="Retention"
            head={["Came back after", "Children", "Returned", "Share"]}
            rows={data.retention.map((r) => [`${r.days} days or more`, r.cohort, r.returned, r.cohort ? `${Math.round((r.returned / r.cohort) * 100)}%` : "n/a"])}
          />
        </>
      )}

      <Table
        title="Installations"
        head={["Installation", "Platform", "Version", "Status", "Last seen", "Last upload"]}
        rows={installations.map((i) => [i.installationId.slice(0, 8), i.platform, i.appVersion, i.status, when(i.lastSeenAt), when(i.lastSyncAt)])}
      />
      <p className="mb-8 flex items-center gap-3 text-sm">
        <label><input type="checkbox" checked={staleOnly} onChange={(e) => { setStaleOnly(e.target.checked); setPage(0); }} /> Only those not syncing</label>
        <button disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
        <button disabled={installations.length < 100} onClick={() => setPage(page + 1)}>Next</button>
      </p>

      <Table
        title="Game availability"
        head={["Game", "Status", ""]}
        rows={games.map((g) => [
          g.gameId,
          g.enabled ? "Available" : "Switched off",
          manager ? (
            <button key="b" aria-label={`${g.enabled ? "Switch off" : "Switch on"} ${g.gameId}`} onClick={() => change("games", "PUT", { gameId: g.gameId, enabled: !g.enabled })}>
              {g.enabled ? "Switch off" : "Switch on"}
            </button>
          ) : null,
        ])}
      />
      <Table
        title="Weekly reports"
        head={["Created", ""]}
        rows={reports.map((r) => [when(r.createdAt), <a key="a" className="underline" href={`/api/admin/reports/${r.id}`}>Download</a>])}
      />

      {manager && (
        <>
          <Table
            title="Administrators"
            head={["Email", "Role", ""]}
            rows={users.map((u) => [
              u.email,
              u.disabled ? "disabled" : u.role,
              !u.disabled && u.email !== me.email ? <button key="b" onClick={() => change(`users/${u.id}`, "DELETE")}>Disable</button> : null,
            ])}
          />
          <form onSubmit={addUser} className="mb-8 flex flex-wrap gap-2">
            <input name="email" type="email" placeholder="Email" aria-label="New administrator email" required />
            <input name="password" type="password" minLength={12} placeholder="Password (12 or more)" aria-label="New administrator password" required autoComplete="new-password" />
            <select name="role" aria-label="Role"><option value="viewer">Viewer</option><option value="manager">Manager</option></select>
            <button>Add administrator</button>
          </form>
          <Table title="Audit log" head={["When", "Who", "Action", "Detail"]} rows={audit.map((a) => [when(a.at), a.actor, a.action, a.detail])} />
        </>
      )}
    </main>
  );
}

export default function Page() {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const signedOut = useCallback(() => setMe(null), []);
  useEffect(() => {
    call<Me>("me").then(setMe, signedOut);
  }, [signedOut]);
  if (me === undefined) return <p className="p-6">Loading…</p>;
  return me ? <Home me={me} onSignedOut={signedOut} /> : <Login onDone={setMe} />;
}
