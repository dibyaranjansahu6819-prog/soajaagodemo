// SOA JAAGO — admin portal sign-in (frontend demo).
//
// The admin portal is a separate app (admin/index.html → this folder) served on
// its own port in development (npm run dev:admin → http://localhost:5174) and,
// in production, on its own sub-domain (e.g. admin.soajaago.com) behind
// Cloudflare Access.
//
// PRODUCTION: replace the demo accounts below with Supabase Auth
// (email + password, then role read from `admin_users` with RLS) and make the
// main admin pass a third factor (face verification / passkey) in an Edge
// Function. Never ship passwords in the client bundle.

export type AdminRole = 'main-admin' | 'local-admin';
/** A local admin belongs to one team. */
export type LocalTeam = 'attendance' | 'events';

export interface AdminAccount {
  id: string;
  name: string;
  email: string;
  /** demo only */
  password: string;
  role: AdminRole;
  team?: LocalTeam;
  active: boolean;
  addedOn: string;
}

export interface AdminSession {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  team?: LocalTeam;
  at: number;
}

const SESSION_KEY = 'jaago_admin_session';
const ACCOUNTS_KEY = 'jaago_local_admins';

export const MAIN_ADMIN: AdminAccount = {
  id: 'adm-main',
  name: 'Core Committee',
  email: 'main@soajaago.com',
  password: 'Main@2026',
  role: 'main-admin',
  active: true,
  addedOn: '2026-08-01',
};

const DEFAULT_LOCAL_ADMINS: AdminAccount[] = [
  { id: 'la-1', name: 'Attendance Desk', email: 'attendance@soajaago.com', password: 'Scan@2026', role: 'local-admin', team: 'attendance', active: true, addedOn: '2026-08-01' },
  { id: 'la-2', name: 'Event & Media Team', email: 'events@soajaago.com', password: 'Event@2026', role: 'local-admin', team: 'events', active: true, addedOn: '2026-08-01' },
];

export const TEAM_LABEL: Record<LocalTeam, string> = {
  attendance: 'Attendance team',
  events: 'Event team (hero posters)',
};

export function getLocalAdmins(): AdminAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    return raw ? (JSON.parse(raw) as AdminAccount[]) : DEFAULT_LOCAL_ADMINS;
  } catch {
    return DEFAULT_LOCAL_ADMINS;
  }
}

export function saveLocalAdmins(list: AdminAccount[]) {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

export type CheckResult =
  | { ok: true; account: AdminAccount }
  | { ok: false; error: string };

export function checkCredentials(email: string, password: string): CheckResult {
  const e = email.trim().toLowerCase();
  const acc = [MAIN_ADMIN, ...getLocalAdmins()].find((a) => a.email.toLowerCase() === e);
  if (!acc || acc.password !== password) return { ok: false, error: 'Email or password is incorrect.' };
  if (!acc.active) return { ok: false, error: 'This admin account is disabled. Contact the main admin.' };
  return { ok: true, account: acc };
}

export function startAdminSession(a: AdminAccount): AdminSession {
  const s: AdminSession = { id: a.id, name: a.name, email: a.email, role: a.role, team: a.team, at: Date.now() };
  try {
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
