import { SUPABASE_KEY, SUPABASE_URL } from './config';
import { appNow } from '../device/clock';

// The few Supabase calls the app needs, over plain fetch: log in with Google's token, refresh,
// log out, read and write your own rows, delete the account. Errors carry a kind:
//   offline  no internet, a timeout or the server is down: try again later
//   auth     the login is no longer good: log in again
//   other    anything else (a bug or a setup problem)
export class ApiError extends Error {
  constructor(kind, message, status) {
    super(message || kind);
    this.kind = kind;
    this.status = status || 0;
  }
}

export function createApi({ url = SUPABASE_URL, key = SUPABASE_KEY, fetch: go = (...a) => globalThis.fetch(...a), timeout = 20000, now = () => appNow() } = {}) {
  async function call(method, path, { token, body, headers } = {}) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), timeout);
    let res;
    let text;
    try {
      res = await go(url + path, {
        method,
        signal: stop.signal,
        headers: { apikey: key, Authorization: `Bearer ${token || key}`, 'Content-Type': 'application/json', ...headers },
        ...(body === undefined ? null : { body: JSON.stringify(body) }),
      });
      text = await res.text();
    } catch (e) {
      throw new ApiError('offline', 'No connection');
    } finally {
      clearTimeout(timer);
    }
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      // Not JSON: a proxy or a login wall on public wifi answered, not Supabase.
      throw new ApiError('offline', 'Unexpected answer', res.status);
    }
    if (res.ok) return json;
    const message = (json && (json.msg || json.message || json.error_description)) || `HTTP ${res.status}`;
    if (res.status >= 500 || res.status === 429 || res.status === 408) throw new ApiError('offline', message, res.status);
    throw new ApiError(res.status === 401 || res.status === 403 ? 'auth' : 'other', message, res.status);
  }

  const session = (r) => {
    if (!r || !r.access_token || !r.refresh_token || !r.user) throw new ApiError('other', 'No login in the answer');
    const m = r.user.user_metadata || {};
    return {
      access: r.access_token,
      refresh: r.refresh_token,
      exp: now() + (r.expires_in || 3600) * 1000,
      user: { id: r.user.id, email: r.user.email || '', name: m.full_name || m.name || '' },
    };
  };

  return {
    signIn: async (idToken) => session(await call('POST', '/auth/v1/token?grant_type=id_token', { body: { provider: 'google', id_token: idToken } })),
    // A 6-digit code by email, then the code for a login. A new address makes a new account.
    sendCode: (email) => call('POST', '/auth/v1/otp', { body: { email, create_user: true } }),
    signInCode: async (email, code) => {
      try {
        return session(await call('POST', '/auth/v1/verify', { body: { type: 'email', email, token: code } }));
      } catch (e) {
        if (e.kind !== 'offline') throw new ApiError('code', e.message, e.status); // wrong, used or too old
        throw e;
      }
    },
    refresh: async (refresh) => {
      try {
        return session(await call('POST', '/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: refresh } }));
      } catch (e) {
        // Supabase answers 400 when a refresh token is used up or revoked.
        if (e.kind === 'other' && e.status === 400) throw new ApiError('auth', e.message, 400);
        throw e;
      }
    },
    signOut: (token) => call('POST', '/auth/v1/logout?scope=local', { token }),
    select: (token, table, query) => call('GET', `/rest/v1/${table}?${query}`, { token }),
    upsert: (token, table, conflict, rows) =>
      call('POST', `/rest/v1/${table}?on_conflict=${conflict}`, { token, body: rows, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } }),
    deleteAccount: (token) => call('POST', '/rest/v1/rpc/delete_my_account', { token, body: {} }),
  };
}
