// SOA JAAGO — admin portal session: what the portal remembers about who is signed in.
//
// The admin portal is a separate app (admin/index.html → this folder) served on its own port in development
// (npm run dev:admin → http://localhost:5174) and, in production, on its own sub-domain (e.g. admin.soajaago.com).
//
// There are NO passwords here. Admins sign in with a one-time password that the server e-mails them (see
// AdminLogin.tsx and adminApi.ts); the real session is the API one (access token in memory + HttpOnly refresh
// cookie). This file only keeps a small, non-secret note of who it is, so the right workspace opens.

export type AdminRole = 'main-admin' | 'local-admin';
/** A local admin belongs to one team. */
export type LocalTeam = 'attendance' | 'events';

export interface AdminSession {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  team?: LocalTeam;
  at: number;
}

/** The signed-in admin as the API describes them (`user` in the sign-in answer). */
export interface ApiAdminUser {
  id: number | string;
  email: string;
  name: string;
  role: string;
  team: string | null;
}

const SESSION_KEY = 'jaago_admin_session';
const LEGACY_KEYS = ['jaago_local_admins']; // the old demo accounts (with passwords) used to be cached here

export const TEAM_LABEL: Record<LocalTeam, string> = {
  attendance: 'Attendance team',
  events: 'Event team (hero posters)',
};

/** Remember who just signed in (from the API's answer) so the right workspace opens. */
export function startAdminSession(user: ApiAdminUser): AdminSession {
  const s: AdminSession = {
    id: String(user.id),
    name: user.name || user.email,
    email: user.email,
    role: user.role === 'main_admin' ? 'main-admin' : 'local-admin',
    team: user.team === 'attendance' || user.team === 'events' ? user.team : undefined,
    at: Date.now(),
  };
  try {
    LEGACY_KEYS.forEach((k) => localStorage.removeItem(k));
    localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
  return s;
}

export function getAdminSession(): AdminSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as AdminSession) : null;
  } catch {
    return null;
  }
}

export function endAdminSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}

/** Parses the member QR payload `JAAGO|<jaagoId>|<memberId>` (or a bare JAAGO ID). */
export function parseAttendanceQR(raw: string): { jaagoId: string; memberId?: string } | null {
  const v = raw.trim();
  const full = /^JAAGO\|(JG-\d{4}-\d{4})\|([\w-]+)$/.exec(v);
  if (full) return { jaagoId: full[1], memberId: full[2] };
  const bare = /^(JG-\d{4}-\d{4})$/i.exec(v);
  if (bare) return { jaagoId: bare[1].toUpperCase() };
  return null;
}

/** Workspace each role lands on after sign-in. */
export const homeFor = (a: { role: AdminRole }) => (a.role === 'main-admin' ? '/admin' : '/local-admin');
