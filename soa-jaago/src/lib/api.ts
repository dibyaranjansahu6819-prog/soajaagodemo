// SOA JAAGO — backend API client (member site + public pages).
//
// One place that knows the API base URL, the access token and how to refresh it.
//   • The access token lives in memory only (never localStorage). On a page load `restoreSession()` asks
//     the backend for a new one with the HttpOnly refresh cookie (CSRF-protected, see apps/accounts/csrf.py).
//   • Every request goes to `${API_BASE}/<path>`; responses are plain JSON (camelCase) except Person 1's
//     endpoints, which the backend sends camelCased too. Bodies are sent exactly as given — Person 1's
//     parser snake_cases camelCase keys, Person 2/3's read them as written.
//   • Errors are `{"error": "message", "fields"?: {...}}`; they surface as `ApiError`.
//
// Configure with NEXT_PUBLIC_API_URL (default http://localhost:8000/api/v1).

export const API_BASE = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1').replace(/\/+$/, '');

/** Origin that serves uploaded media (avatars, posters) — the API origin without `/api/v1`. */
export const MEDIA_ORIGIN = API_BASE.replace(/\/api\/v1$/, '');

export class ApiError extends Error {
  status: number;
  fields?: Record<string, string[] | string>;
  constructor(status: number, message: string, fields?: Record<string, string[] | string>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fields = fields;
  }
}

type Query = Record<string, string | number | boolean | undefined | null>;

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Query;
  /** Skip the Authorization header (public reads, login). */
  anonymous?: boolean;
  /** Send FormData / Blob as-is (file uploads). */
  raw?: boolean;
  signal?: AbortSignal;
}

// ---------------------------------------------------------------- session state

let accessToken: string | null = null;
let refreshing: Promise<boolean> | null = null;
const listeners = new Set<() => void>();

export const getAccessToken = () => accessToken;
export const hasAccessToken = () => accessToken !== null;

// A harmless "someone signed in here" flag, so a visitor who never signed in does not ask the server for a
// session (and log a 401) on every page. It holds no token and grants nothing.
const HINT_KEY = 'jaago_has_session';
const hasSessionHint = () => {
  try {
    return localStorage.getItem(HINT_KEY) === '1';
  } catch {
    return true; // storage unavailable: just ask the server
  }
};
const setSessionHint = (on: boolean) => {
  try {
    if (on) localStorage.setItem(HINT_KEY, '1');
    else localStorage.removeItem(HINT_KEY);
  } catch {
    /* ignore */
  }
};

export function setAccessToken(token: string | null) {
  accessToken = token;
  setSessionHint(token !== null);
  listeners.forEach((fn) => fn());
}

/** Subscribe to sign-in / sign-out changes (used by the session hook). */
export function onSessionChange(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

let csrfToken: string | null = null;

async function getCsrf(): Promise<string> {
  if (csrfToken) return csrfToken;
  const res = await fetch(`${API_BASE}/auth/csrf/`, { credentials: 'include' });
  if (!res.ok) throw new ApiError(res.status, 'Could not start a secure session.');
  const data = (await res.json()) as { csrfToken?: string; csrf_token?: string };
  csrfToken = data.csrfToken ?? data.csrf_token ?? '';
  return csrfToken;
}

/** Trade the refresh cookie for a new access token. Resolves false when there is no valid session. */
export function refreshSession(): Promise<boolean> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const csrf = await getCsrf();
      const res = await fetch(`${API_BASE}/auth/refresh/`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-CSRFToken': csrf },
      });
      if (!res.ok) {
        setAccessToken(null);
        return false;
      }
      const data = (await res.json()) as { accessToken?: string; access_token?: string };
      const token = data.accessToken ?? data.access_token ?? null;
      setAccessToken(token);
      return token !== null;
    } catch {
      setAccessToken(null);
      return false;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

let restored: Promise<boolean> | null = null;
/** Once per page load: pick the session back up from the refresh cookie. */
export function restoreSession(): Promise<boolean> {
  if (!restored) restored = hasSessionHint() ? refreshSession() : Promise.resolve(false);
  return restored;
}

export async function signOutRequest() {
  try {
    const csrf = await getCsrf();
    await fetch(`${API_BASE}/auth/logout/`, { method: 'POST', credentials: 'include', headers: { 'X-CSRFToken': csrf } });
  } catch {
    /* the token is dropped below either way */
  }
  csrfToken = null;
  restored = null;
  setAccessToken(null);
}

// ---------------------------------------------------------------- requests

function buildUrl(path: string, query?: Query) {
  const url = `${API_BASE}/${path.replace(/^\/+/, '')}`;
  if (!query) return url;
  const qs = new URLSearchParams();
  Object.entries(query).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  });
  const s = qs.toString();
  return s ? `${url}${url.includes('?') ? '&' : '?'}${s}` : url;
}

async function parseError(res: Response): Promise<ApiError> {
  let message = res.statusText || 'Request failed.';
  let fields: ApiError['fields'];
  try {
    const body = await res.json();
    if (body && typeof body === 'object') {
      if (typeof body.error === 'string') message = body.error;
      else if (typeof body.detail === 'string') message = body.detail;
      if (body.fields && typeof body.fields === 'object') fields = body.fields;
    }
  } catch {
    /* non-JSON error body */
  }
  if (res.status === 429) message = message === res.statusText ? 'Too many requests — please wait a moment.' : message;
  return new ApiError(res.status, message, fields);
}

export async function api<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, anonymous, raw, signal } = opts;

  const send = () => {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (!anonymous && accessToken) headers.Authorization = `Bearer ${accessToken}`;
    let payload: BodyInit | undefined;
    if (body !== undefined) {
      if (raw) payload = body as BodyInit;
      else {
        headers['Content-Type'] = 'application/json';
        payload = JSON.stringify(body);
      }
    }
    return fetch(buildUrl(path, query), { method, headers, body: payload, credentials: 'include', signal });
  };

  let res = await send();
  if (res.status === 401 && !anonymous && (await refreshSession())) res = await send();
  if (!res.ok) throw await parseError(res);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const apiGet = <T,>(path: string, query?: Query, opts: Omit<RequestOptions, 'method' | 'query' | 'body'> = {}) =>
  api<T>(path, { ...opts, query });
export const apiPost = <T,>(path: string, body?: unknown, opts: Omit<RequestOptions, 'method' | 'body'> = {}) =>
  api<T>(path, { ...opts, method: 'POST', body: body ?? {} });
export const apiPut = <T,>(path: string, body?: unknown, opts: Omit<RequestOptions, 'method' | 'body'> = {}) =>
  api<T>(path, { ...opts, method: 'PUT', body });
export const apiPatch = <T,>(path: string, body?: unknown) => api<T>(path, { method: 'PATCH', body });
export const apiDelete = <T,>(path: string) => api<T>(path, { method: 'DELETE' });

/** Public, cacheable reads: no Authorization header. */
export const publicGet = <T,>(path: string, query?: Query) => api<T>(path, { query, anonymous: true });

/** DRF-paginated list envelope. */
export interface Page<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

/** Public lists come either as a bare array or a paginated envelope — normalise to an array. */
export const rowsOf = <T,>(data: T[] | Page<T> | null | undefined): T[] => (Array.isArray(data) ? data : data?.results ?? []);

/** Make an API-relative media path absolute. Absolute URLs pass through. */
export function mediaUrl(path: string | null | undefined): string {
  if (!path) return '';
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  return `${MEDIA_ORIGIN}${path.startsWith('/') ? '' : '/'}${path}`;
}

/** Human message for any thrown value. */
export function errorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof TypeError) return 'Cannot reach the server. Check your connection and try again.';
  return fallback;
}
