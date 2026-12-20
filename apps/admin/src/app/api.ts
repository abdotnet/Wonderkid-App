export type Role = "viewer" | "manager";
export interface Me { email: string; role: Role }
export interface Count { name: string; value: number }
export interface Dashboard {
  accounts: number; installations: number; online: number; stale: number; childProfiles: number;
  dailyActive: number; weeklyActive: number; monthlyActive: number; averageSessionSeconds: number;
  registrations: Count[]; newInstallations: Count[]; games: Count[]; versions: Count[];
  retention: { days: number; cohort: number; returned: number }[];
}
export interface Installation {
  installationId: string; platform: string; appVersion: string;
  lastSeenAt: string; lastSyncAt: string | null; status: "online" | "offline" | "stale";
}
export interface Game { gameId: string; enabled: boolean }
export interface AdminUser { id: string; email: string; role: Role; disabled: boolean }
export interface Audit { id: number; at: string; actor: string; action: string; detail: string }
export interface Report { id: string; createdAt: string }

export class Failed extends Error {
  constructor(public status: number) {
    super(
      { 401: "Wrong email or password, or your session ended.", 403: "Only managers can do that.", 409: "That administrator already exists.", 429: "Too many attempts. Wait a minute." }[status] ??
        "The request could not be completed.",
    );
  }
}

/** The session cookie is HttpOnly, so scripts never see it. */
export async function call<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(`/api/admin/${path}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw new Failed(response.status);
  return (response.status === 204 ? undefined : await response.json()) as T;
}
