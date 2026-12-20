# WonderKid Games

One offline desktop app with 18 educational games, built with Tauri 2, Next.js and Phaser 4.

Built so far: parent accounts, child profiles and parent PIN, the game hub, the 18-game
catalogue, the learning engine, rewards, offline safeguards, background sync, parental controls,
the admin dashboard, and security basics ([details](docs/security-and-privacy.md)).

## Layout

| Path | What |
| --- | --- |
| `apps/desktop/src` | Next.js UI, exported as static files |
| `apps/desktop/src/content` | The curated dataset (language, science, world, logic) |
| `apps/desktop/src/games` | Game generators, registry and the shared Phaser board |
| `apps/desktop/src-tauri` | Rust core: SQLite, sign-in, profiles, progress, rewards, sync |
| `apps/admin` | Admin dashboard (Next.js), served by the API at `/admin` |
| `services/api` | ASP.NET Core API: sync, devices, admin figures, password reset (PostgreSQL) |

## Prerequisites

Node 22, .NET SDK 10, Rust, the Visual Studio C++ build tools with a Windows SDK,
and Docker for the local database.

## Run

```sh
npm install

# Cloud API (optional: the desktop app works without it)
cd services/api
docker compose up -d --wait
dotnet tool restore
dotnet ef database update --project DesktopGames.Api
dotnet run --project DesktopGames.Api --launch-profile http   # reset links are printed to this log

# Desktop app, from the repository root
DESKTOPGAMES_API_URL=http://localhost:5112 npm run dev        # PowerShell: $env:DESKTOPGAMES_API_URL="http://localhost:5112"; npm run dev
```

Without `DESKTOPGAMES_API_URL` the app shows that cloud sync is not set up. Release builds
(`npm run build`) take the URL from that variable at compile time and require HTTPS.

## Test

```sh
npm test                                     # UI and content tests
npm run e2e -w apps/desktop                  # games played in Edge, Rust commands stubbed
cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml
sh scripts/rust-test.sh                      # same Rust tests in Linux, if the Windows C++ tools are missing
dotnet test services/api
```

## Games and content

A game is a function that returns challenges for an age band (Explorers 4–6, Builders 7–9,
Innovators 10–12) and a level from 1 to 5. Eight interaction types are drawn by one Phaser
board: choose, order, match, sort, memory, maze, robot programming and painting.

- Maths, patterns, memory, mazes and robot courses are generated, seeded so a saved round
  can be rebuilt exactly.
- Other subjects come from `src/content`. Each item has a difficulty tier, a topic, a hint and
  an explanation. `games.test.ts` checks every game at every band and level.
- To add a game, write a generator and list it in `src/games/registry.ts`.

## Learning engine

A level with at least 80% solved first time without a hint moves up; under 50% moves down.
Any level already reached can be replayed. Topics a child is struggling with are favoured in
curated games. Parents see strengths, gaps and weekly progress, and can switch games off for
each child.

## Rewards

A finished round earns 10 points per star. Points are kept in an append-only ledger with one
entry per round, purchase, claim or refund, so nothing can be counted twice. Badges unlock
automatically. Points buy extra avatars and frames, or family rewards a parent has set up; the
parent marks a reward as given or returns the points.

## Offline and safety of data

- Games, content, sounds (generated with Web Audio) and fonts (the system's) need no network.
- SQLite runs in WAL mode with full synchronisation. A finished round is checkpointed before it
  is recorded, and recording it is one transaction.
- A backup is taken at each good start. A damaged database is renamed, not deleted, and the
  backup is restored.

## Background sync

- Every change is queued in SQLite in the same transaction that makes it, and removed only
  when the cloud acknowledges it. Failed attempts back off from 15 seconds to 15 minutes, and
  reconnecting retries at once.
- Events carry a UUID, so re-sending is harmless. The newest profile revision wins; a deleted
  profile stays deleted and its name is erased from the cloud.
- Device tokens are renewed after 30 days and expire after 180 days without renewal.
- Sync is upload only: it does not copy profiles or progress to a second computer.

## Parental controls

Behind the parent PIN, for each child: a daily time limit, hardest level, games and categories,
sound and music volume, 15 extra minutes, progress and time spent, and PDF or CSV export to the
Downloads folder. A child is warned at five and one minutes, may finish the round in progress (up
to ten more minutes), then sees a break screen. Time is counted only while a child's screen is
visible.

## Admin dashboard

```sh
npm run build:admin    # copies the dashboard into the API
```

Set `Admin__Email` and `Admin__Password` (12 characters or more) to create the first manager at
their first sign-in, then open `/admin/` on the API. Viewers see and export figures; managers can
also switch games off, add or disable administrators and read the audit log. A report is stored
weekly, and emailed if `Admin__ReportRecipients` and SMTP are set. Metric definitions are in
`services/api/DesktopGames.Api/Metrics.cs`.

## Sound and accessibility

Effects and optional music are generated on the computer. "Read to me" uses an installed English
voice; there is no recorded narration. Younger bands get larger text and controls. Game boards
work from the keyboard (arrows and Enter), except painting.

## How accounts work

- Registration and sign-in are entirely local. SQLite stores an Argon2id hash, never the password.
- "Keep me signed in" lasts 30 days, using a random token in Windows Credential Manager.
- A 4–6 digit parent PIN guards profiles, reports and sign-out. Rust enforces this, not the UI.
- Signing in with the right password and playing never wait for the network.
- When a cloud URL is configured, sync uploads the parent's account ID, name, email and password
  hash. Children's details and results are uploaded only if the parent turns sharing on.

## Known gaps

- The Windows app has not yet been compiled or run; screen reader support is limited.
- A forgotten password can only be recovered for an account that has synced.
- The API does not verify email ownership.
- The curated dataset is a starter set and should be reviewed by a teacher before release.
- Phaser boards are not visible to screen readers.
- Screen time relies on the computer's clock.
- Production needs `ConnectionStrings:Db`, `PublicUrl` and `Smtp:*` settings, and forwarded-header
  configuration behind a proxy (rate limits are per client IP).
