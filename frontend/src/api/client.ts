export interface ApiError { code: string; message: string; details?: unknown }

export class ApiRequestError extends Error {
  constructor(public status: number, public error: ApiError) { super(error.message); }
  get details(): Record<string, string> {
    const d = this.error.details as Record<string, string> | undefined;
    return d && typeof d === 'object' ? d : {};
  }
}

const BASE = (import.meta as { env?: Record<string, string> }).env?.VITE_API_BASE_URL ?? '/api';
const TOKEN_KEY = 'revcheck.tokens';

export interface Tokens { accessToken: string; refreshToken: string }

export function loadTokens(): Tokens | null {
  try { const raw = localStorage.getItem(TOKEN_KEY); return raw ? (JSON.parse(raw) as Tokens) : null; } catch { return null; }
}
export function saveTokens(t: Tokens | null): void {
  if (t) localStorage.setItem(TOKEN_KEY, JSON.stringify(t)); else localStorage.removeItem(TOKEN_KEY);
}

let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(fn: () => void): void { onUnauthorized = fn; }

// Share one refresh across overlapping requests. Ignore stale replies after logout or an organization switch.
let refreshing: { token: string; promise: Promise<boolean> } | undefined;
async function renew(token: string): Promise<boolean> {
  if (refreshing?.token === token) return refreshing.promise;
  const promise = (async () => {
    const response = await fetch(BASE + '/v1/auth/refresh', {
      method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({refreshToken:token}),
    });
    if (token !== loadTokens()?.refreshToken) return false;
    if (response.ok) {
      const {data} = await response.json();
      if (token !== loadTokens()?.refreshToken) return false;
      saveTokens({accessToken:data.accessToken, refreshToken:data.refreshToken});
      return true;
    }
    if (response.status === 401 || response.status === 403) {
      saveTokens(null);
      onUnauthorized?.();
    }
    return false;
  })();
  refreshing = { token, promise };
  try { return await promise; }
  finally { if (refreshing?.promise === promise) refreshing = undefined; }
}

async function request(path:string, init:RequestInit = {}):Promise<Response> {
  const send = (token?: string) => {
    const headers = new Headers(init.headers);
    if (token) headers.set('Authorization', 'Bearer ' + token);
    return fetch(BASE + '/v1' + path, {...init, headers});
  };
  const tokens = loadTokens();
  const response = await send(tokens?.accessToken);
  if (response.status === 401 && tokens?.refreshToken && (!path.startsWith('/auth/') || path === '/auth/me')
      && tokens.refreshToken === loadTokens()?.refreshToken && await renew(tokens.refreshToken)) {
    return send(loadTokens()?.accessToken);
  }
  return response;
}

async function rawRequest<T>(path: string, init?: RequestInit): Promise<{ data: T; meta?: Meta }> {
  const res = await request(path, {...init,headers:{'Content-Type':'application/json', ...init?.headers}});
  let body: { success?: boolean; data?: T; meta?: Meta; error?: ApiError } = {};
  try { body = await res.json(); } catch { /* non-JSON */ }
  if (!res.ok) throw new ApiRequestError(res.status, body.error ?? { code: 'ERROR', message: `Request failed (${res.status})` });
  return { data: body.data as T, meta: body.meta };
}

export interface Meta { page: number; pageSize: number; total: number; totalPages: number }

export const api = {
  async get<T>(path: string, params?: Record<string, string | number | boolean | undefined | null>): Promise<{ data: T; meta?: Meta }> {
    const qs = params ? '?' + Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&') : '';
    return rawRequest<T>(path + qs);
  },
  post<T>(path: string, body?: unknown): Promise<{ data: T; meta?: Meta }> { return rawRequest<T>(path, { method: 'POST', body: JSON.stringify(body ?? {}) }); },
  put<T>(path: string, body?: unknown): Promise<{ data: T; meta?: Meta }> { return rawRequest<T>(path, { method: 'PUT', body: JSON.stringify(body ?? {}) }); },
  patch<T>(path: string, body?: unknown): Promise<{ data: T; meta?: Meta }> { return rawRequest<T>(path, { method: 'PATCH', body: JSON.stringify(body ?? {}) }); },
  del<T>(path: string): Promise<{ data: T; meta?: Meta }> { return rawRequest<T>(path, { method: 'DELETE' }); },
  async upload<T>(path: string, file: File, fields: Record<string, string> = {}): Promise<{ data: T }> {
    const form = new FormData();
    form.append('file', file);
    for (const [k, v] of Object.entries(fields)) if (v) form.append(k, v);
    const res = await request(path, { method: 'POST', body: form });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiRequestError(res.status, json.error ?? { code: 'ERROR', message: 'Upload failed' });
    return { data: json.data };
  },
  /** Authenticated download (exports, PDFs, document files). */
  async download(path: string, filename: string): Promise<void> {
    const res = await request(path);
    if (!res.ok) { const j = await res.json().catch(() => ({})); throw new ApiRequestError(res.status, j.error ?? { code: 'ERROR', message: 'Download failed' }); }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  },
  /** Fetches a binary as a blob (document previews). */
  async blob(path: string): Promise<Blob> {
    const res = await request(path);
    if (!res.ok) throw new ApiRequestError(res.status, { code: 'ERROR', message: 'Could not load file' });
    return res.blob();
  },
};

export function errorMessage(e: unknown, fallback = 'Something went wrong'): string {
  if (e instanceof ApiRequestError) return e.error.message;
  if (e instanceof Error) return e.message;
  return fallback;
}
