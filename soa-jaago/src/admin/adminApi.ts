// SOA JAAGO — admin portal API client.
//
// Admins have their own realm on the backend: their own access token (kept in memory), their own refresh cookie
// (path /api/v1/auth/admin/) and their own endpoints. This is the admin twin of src/lib/api.ts.
//
// Admins have no fixed password. `adminRequestCode()` asks the server to e-mail a one-time password and
// `adminVerifyCode()` signs in with it, so every panel reads and writes real data.
import { useCallback, useEffect, useState } from 'react';
import { API_BASE, ApiError, errorMessage } from '../lib/api';

export { ApiError, errorMessage };

let accessToken: string | null = null;
let csrfToken: string | null = null;
let refreshing: Promise<boolean> | null = null;
const HINT = 'jaago_admin_has_session';

const hint = () => {
  try {
    return localStorage.getItem(HINT) === '1';
  } catch {
    return true;
  }
};
const setHint = (on: boolean) => {
  try {
    if (on) localStorage.setItem(HINT, '1');
    else localStorage.removeItem(HINT);
  } catch {
    /* ignore */
  }
};

export const hasAdminToken = () => accessToken !== null;

async function getCsrf(): Promise<string> {
  if (csrfToken) return csrfToken;
  const res = await fetch(`${API_BASE}/auth/csrf/`, { credentials: 'include' });
  if (!res.ok) throw new ApiError(res.status, 'Could not start a secure session.');
  const body = (await res.json()) as { csrfToken?: string; csrf_token?: string };
  csrfToken = body.csrfToken ?? body.csrf_token ?? '';
  return csrfToken;
}

/** Trade the admin refresh cookie for a new access token. */
export function refreshAdmin(): Promise<boolean> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/admin/refresh/`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-CSRFToken': await getCsrf() },
      });
      if (!res.ok) {
        accessToken = null;
        setHint(false);
        return false;
      }
      const body = (await res.json()) as { accessToken?: string; access_token?: string };
      accessToken = body.accessToken ?? body.access_token ?? null;
      setHint(accessToken !== null);
      return accessToken !== null;
    } catch {
      accessToken = null;
      return false;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

let restored: Promise<boolean> | null = null;
/** Once per page load: pick the admin API session back up from its cookie. */
export function restoreAdmin(): Promise<boolean> {
  if (accessToken) return Promise.resolve(true);
  if (!restored) restored = hint() ? refreshAdmin() : Promise.resolve(false);
  return restored;
}

export interface AdminUser {
  id: number;
  email: string;
  name: string;
  role: string;
  team: string | null;
}

async function postPublic(path: string, payload: unknown, fallback: string) {
  const res = await fetch(`${API_BASE}/${path}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, typeof body.error === 'string' ? body.error : fallback);
  return body;
}

/** Step 1 of signing in: the server e-mails a one-time password. The answer is the same for any e-mail address. */
export async function adminRequestCode(email: string, captchaToken: string): Promise<string> {
  const body = await postPublic('auth/admin/code/request/', { email, captchaToken }, 'Could not send the password. Please try again.');
  return typeof body.message === 'string' ? body.message : 'If that email belongs to an admin, a one-time password has been sent.';
}

/** Step 2: sign in to the API (admin realm) with the one-time password from the e-mail. */
export async function adminVerifyCode(email: string, code: string): Promise<AdminUser> {
  const body = await postPublic('auth/admin/code/verify/', { email, code }, 'Sign-in failed.');
  accessToken = body.accessToken ?? body.access_token ?? null;
  restored = Promise.resolve(true);
  setHint(true);
  return body.user as AdminUser;
}

/** The "this was not me" link in the e-mail sent to the OLD address when a sign-in e-mail change is requested. */
export async function adminCancelEmailChangeByLink(token: string): Promise<boolean> {
  const body = await postPublic('auth/admin/email-change/cancel/', { token }, 'Could not cancel the change.');
  return body.cancelled === true;
}

export async function adminSignOut() {
  try {
    await fetch(`${API_BASE}/auth/admin/logout/`, { method: 'POST', credentials: 'include', headers: { 'X-CSRFToken': await getCsrf() } });
  } catch {
    /* the token is dropped below either way */
  }
  accessToken = null;
  csrfToken = null;
  restored = null;
  setHint(false);
}

type Query = Record<string, string | number | boolean | undefined | null>;

interface Opts {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Query;
  raw?: boolean;
}

function url(path: string, query?: Query) {
  const u = `${API_BASE}/${path.replace(/^\/+/, '')}`;
  const qs = new URLSearchParams();
  Object.entries(query ?? {}).forEach(([k, v]) => v !== undefined && v !== null && v !== '' && qs.set(k, String(v)));
  const s = qs.toString();
  return s ? `${u}?${s}` : u;
}

export async function adminApi<T = unknown>(path: string, opts: Opts = {}): Promise<T> {
  const { method = 'GET', body, query, raw } = opts;
  const send = () => {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    let payload: BodyInit | undefined;
    if (body !== undefined) {
      if (raw) payload = body as BodyInit;
      else {
        headers['Content-Type'] = 'application/json';
        payload = JSON.stringify(body);
      }
    }
    return fetch(url(path, query), { method, headers, body: payload, credentials: 'include' });
  };
  let res = await send();
  if (res.status === 401 && (await refreshAdmin())) res = await send();
  if (!res.ok) {
    let message = res.statusText || 'Request failed.';
    let fields: ApiError['fields'];
    try {
      const b = await res.json();
      if (typeof b?.error === 'string') message = b.error;
      else if (typeof b?.detail === 'string') message = b.detail;
      if (b?.fields && typeof b.fields === 'object') fields = b.fields;
    } catch {
      /* non-JSON error */
    }
    throw new ApiError(res.status, message, fields);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const aGet = <T,>(path: string, query?: Query) => adminApi<T>(path, { query });
export const aPost = <T,>(path: string, body?: unknown) => adminApi<T>(path, { method: 'POST', body: body ?? {} });
export const aPatch = <T,>(path: string, body?: unknown) => adminApi<T>(path, { method: 'PATCH', body });
export const aPut = <T,>(path: string, body?: unknown) => adminApi<T>(path, { method: 'PUT', body });
export const aDelete = <T,>(path: string) => adminApi<T>(path, { method: 'DELETE' });

/** DRF list envelope or bare array → array. */
export const rows = <T,>(d: unknown): T[] => (Array.isArray(d) ? (d as T[]) : ((d as { results?: T[] } | null)?.results ?? []));

/**
 * Load data for a panel. `deps` re-runs it (e.g. a search box); `reload()` runs it again after a write.
 * Waits for the admin session to be restored first, so a page refresh does not flash an error.
 */
export function useAdminData<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const [state, setState] = useState<{ data: T | null; loading: boolean; error: string | null }>({ data: null, loading: true, error: null });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    restoreAdmin()
      .then(() => load())
      .then((data) => alive && setState({ data, loading: false, error: null }))
      .catch((e: unknown) => alive && setState({ data: null, loading: false, error: errorMessage(e, 'Could not load this panel.') }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, ...deps]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}
