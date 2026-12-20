# Security and privacy

## What is held, and where

| Data | On the computer | In the cloud |
| --- | --- | --- |
| Parent name, email, password hash (Argon2id) | SQLite | After sync, if a cloud address is configured |
| Parent PIN hash | SQLite | Never |
| Children: nickname, age, avatar, results, play time | SQLite | Only if the parent turns sharing on |
| Family reward titles, answers to individual questions | SQLite | Never |
| Session and device tokens | Windows Credential Manager / Keychain | Hashes only |

A random installation ID, the platform and the app version are sent to identify devices.

## Protections

- The web view has no database, file or network access; it can only call the app's commands.
  The content security policy blocks remote content, and no Tauri plugin permissions are granted.
- Parent actions are checked in Rust, with PIN and password lockouts.
- The database is **not encrypted**. It relies on the Windows user account and, ideally, BitLocker.
  Anyone who can read that user's files can read children's nicknames and results.
- Administrators see counts and installations, never names, emails or children's details.
  Sign-ins, failed sign-ins, exports and changes are written to an audit log.

## Deletion

Deleting a child removes their local records and name. Turning sharing off asks the cloud to
erase children's data. Deleting the account erases the computer's records, backup and damaged
copies, then removes the cloud account when online. Database backups made by the server's
operator are outside the app: give them a retention period.

## Updates

There is no automatic updater, so nothing interrupts play. A new installer upgrades the database
in place; a backup is taken at each good start.

## Before release

- Get a legal review for children's privacy law where you ship (for example GDPR with the UK
  Age Appropriate Design Code, COPPA, or the NDPA). The app has no privacy notice yet.
- Obtain a code-signing certificate; see `.github/workflows/release.yml`.
- Commission an independent penetration test of the API.
- Serve the API over HTTPS, and keep the admin address off the public internet if you can.
