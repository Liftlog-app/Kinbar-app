// A pretend Kinbar server for tests: Google logins, one private set of rows per user, and the
// same "newest wins" rule as ops/accounts/kinbar-schema.sql.
import { ApiError } from '../src/account/api';

export function fakeCloud() {
  const users = {}; // uid -> { profiles: row, workouts: { id: row } }
  let clock = Date.parse('2026-12-02T00:00:00Z');
  let online = true;
  let n = 0;
  const tokens = {}; // access -> uid
  const log = [];
  const codes = []; // addresses a code was sent to
  let cut = 0; // lose the connection on this read of workouts, counting from now
  const stamp = () => new Date((clock += 1000)).toISOString();
  const need = (tk) => {
    if (!online) throw new ApiError('offline', 'No connection');
    const uid = tokens[tk];
    if (!uid || !users[uid]) throw new ApiError('auth', 'bad token', 401);
    return users[uid];
  };
  const login = (uid) => {
    const access = `a${++n}`;
    tokens[access] = uid;
    return { access, refresh: `r:${uid}`, exp: Date.now() + 3600e3, user: { id: uid, email: `${uid}@test.invalid`, name: uid } };
  };
  const keep = (old, row) => (old && (row.updated < old.updated || (old.deleted && !row.deleted && row.updated === old.updated)) ? old : { ...row, doc: row.doc == null ? null : JSON.parse(JSON.stringify(row.doc)), changed_at: stamp() });
  return {
    users,
    log,
    codes,
    cutAfter: (n) => {
      cut = n;
    },
    offline: (v) => {
      online = !v;
    },
    dropTokens: () => Object.keys(tokens).forEach((k) => delete tokens[k]),
    api: {
      async signIn(idToken) {
        if (!online) throw new ApiError('offline', 'No connection');
        users[idToken] = users[idToken] || { profile: null, workouts: {} };
        return login(idToken);
      },
      async sendCode(email) {
        if (!online) throw new ApiError('offline', 'No connection');
        codes.push(email);
      },
      async signInCode(email, code) {
        if (!online) throw new ApiError('offline', 'No connection');
        if (code !== '123456') throw new ApiError('code', 'Token has expired or is invalid', 403);
        users[email] = users[email] || { profile: null, workouts: {} };
        return login(email);
      },
      async refresh(r) {
        if (!online) throw new ApiError('offline', 'No connection');
        const uid = r.slice(2);
        if (!users[uid]) throw new ApiError('auth', 'gone', 400);
        return login(uid);
      },
      async signOut() {},
      async select(tk, table, q) {
        const u = need(tk);
        if (table === 'kinbar_profiles') return u.profile ? [u.profile] : [];
        const p = Object.fromEntries(q.split('&').map((x) => x.split(/=(.*)/s).slice(0, 2)));
        if (cut && p.select.includes('doc') && !--cut) {
          online = false;
          need(tk);
        }
        const since = p.changed_at ? Date.parse(decodeURIComponent(p.changed_at.slice(4))) : 0;
        return Object.values(u.workouts)
          .filter((r) => Date.parse(r.changed_at) >= since)
          .sort((a, b) => (/^id\.desc/.test(p.order) ? (a.id < b.id ? 1 : -1) : /^id/.test(p.order) ? (a.id < b.id ? -1 : 1) : a.changed_at < b.changed_at ? -1 : 1))
          .slice(+p.offset, +p.offset + +p.limit)
          .map((r) => JSON.parse(JSON.stringify(r)));
      },
      async upsert(tk, table, conflict, rows) {
        const u = need(tk);
        log.push([table, rows.length]);
        if (table === 'kinbar_profiles') u.profile = keep(u.profile, rows[0]);
        else for (const r of rows) u.workouts[r.id] = keep(u.workouts[r.id], r);
        return null;
      },
      async deleteAccount(tk) {
        need(tk);
        delete users[tokens[tk]];
      },
    },
  };
}
export function memStorage() {
  const mem = new Map();
  return { mem, getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v), removeItem: async (k) => void mem.delete(k) };
}
export const fakeGoogle = (uid) => {
  const g = { uid, next: null, signIn: async () => g.next || { idToken: g.uid }, signOut: async () => {}, revoke: async () => {} };
  return g;
};
