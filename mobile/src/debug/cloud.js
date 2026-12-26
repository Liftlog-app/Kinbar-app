// The pretend server and Google login of test mode. Same shape as src/account/api.js and
// google.js, same "newest wins" rule as ops/accounts/kinbar-schema.sql. It lives in the test
// profile's own storage; nothing here can reach the internet.
import { ApiError } from '../account/api';
import { realNow } from '../device/clock';

export const NET = [
  ['ok', 'Working normally'],
  ['offline', 'Offline'],
  ['slow', 'Slow internet (3 seconds a step)'],
  ['backup', 'Backup fails, login works'],
  ['expired', 'Login has run out'],
];
export const LOGIN = [
  ['ok', 'Works'],
  ['cancel', 'You close the Google window'],
  ['fail', 'Google login fails'],
];
const copy = (x) => JSON.parse(JSON.stringify(x));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// mode(): { net, login, uid }. saved: what serialize() gave, or null. onChange after a write.
export function createCloud({ saved, mode, onChange = () => {}, slowMs = 3000 }) {
  const s = saved && saved.users ? copy(saved) : { users: {}, n: 0 };
  // Rows are stamped in order, whatever the pretend date does.
  const stamp = () => new Date(Date.parse('2020-01-01T00:00:00Z') + ++s.n * 1000).toISOString();
  const user = (uid) => (s.users[uid] = s.users[uid] || { profile: null, workouts: {} });
  async function gate({ write, login } = {}) {
    const { net } = mode();
    if (net === 'slow') await wait(slowMs);
    if (net === 'offline') throw new ApiError('offline', 'No connection (test mode)');
    if (login) return;
    if (net === 'expired') throw new ApiError('auth', 'Login has run out (test mode)', 400);
    if (net === 'backup' && write) throw new ApiError('other', 'The server said no (test mode)', 500);
  }
  const session = (uid) => ({ access: `test:${uid}`, refresh: `test:${uid}`, exp: realNow() + 100 * 365 * 864e5, user: { id: uid, email: `${uid}@test.invalid`, name: 'Test lifter' } });
  const of = (tk) => {
    const uid = String(tk).slice(5);
    if (!s.users[uid]) throw new ApiError('auth', 'No such test login', 401);
    return s.users[uid];
  };
  const keep = (old, row) => {
    if (old && (row.updated < old.updated || (old.deleted && !row.deleted && row.updated === old.updated))) return old;
    return { ...row, doc: row.doc == null ? null : copy(row.doc), changed_at: stamp() };
  };
  const api = {
    async signIn(uid) {
      await gate({ login: true });
      user(uid);
      return session(uid);
    },
    async sendCode() { await gate({ login: true }); },
    async signInCode(email, code) {
      await gate({ login: true });
      if (code !== '123456') throw new ApiError('code', 'Wrong code', 403);
      const { uid } = mode();
      user(uid);
      return session(uid);
    },
    async refresh(r) {
      await gate();
      return session(String(r).slice(5));
    },
    async signOut() {},
    async select(tk, table, q) {
      await gate();
      const u = of(tk);
      if (table === 'kinbar_profiles') return u.profile ? [copy(u.profile)] : [];
      const p = Object.fromEntries(q.split('&').map((x) => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)]));
      const since = p.changed_at ? Date.parse(decodeURIComponent(p.changed_at.slice(4))) : 0;
      const [by, dir] = p.order.split(',')[0].split('.');
      const sign = dir === 'desc' ? -1 : 1;
      return copy(Object.values(u.workouts)
        .filter((r) => Date.parse(r.changed_at) >= since)
        .sort((a, b) => (a[by] < b[by] ? -sign : a[by] > b[by] ? sign : 0))
        .slice(+p.offset, +p.offset + +p.limit));
    },
    async upsert(tk, table, conflict, rows) {
      await gate({ write: true });
      const u = of(tk);
      if (table === 'kinbar_profiles') u.profile = keep(u.profile, rows[0]);
      else for (const r of rows) u.workouts[r.id] = keep(u.workouts[r.id], r);
      onChange();
      return null;
    },
    async deleteAccount(tk) {
      await gate({ write: true });
      of(tk);
      delete s.users[String(tk).slice(5)];
      onChange();
    },
  };
  const google = {
    async signIn() {
      const { login, uid, net } = mode();
      if (net === 'slow') await wait(slowMs / 2);
      if (login === 'cancel') return { cancelled: true };
      if (net === 'offline') return { error: 'offline', code: '7' };
      if (login === 'fail') return { error: 'other', code: 'TEST' };
      return { idToken: uid };
    },
    async signOut() {},
    async revoke() {},
  };
  return {
    api,
    google,
    serialize: () => copy(s),
    // What another phone with the same login would have done.
    otherPhone(uid, fn) {
      const u = user(uid);
      fn({ workouts: u.workouts, put: (row) => { u.workouts[row.id] = { ...copy(row), changed_at: stamp() }; } });
      onChange();
    },
    // Fill the account as if this data had been backed up all along.
    fill(uid, data) {
      const u = { profile: data.profile ? { doc: copy(data.profile), updated: Math.round(+data.pAt || 1) } : null, workouts: {} };
      for (const [id, doc] of Object.entries(data.sessions || {})) u.workouts[id] = { id, doc: copy(doc), updated: Math.round(+doc.updated || 0), deleted: false, changed_at: stamp() };
      s.users[uid] = u;
      onChange();
    },
    clear(uid) {
      delete s.users[uid];
      onChange();
    },
  };
}
