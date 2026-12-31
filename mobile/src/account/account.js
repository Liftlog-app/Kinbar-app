import { mergeData, sameData } from '../data/merge';
import { emptyData, normalize, parse } from '../data/shape';
import { keepHealthNo } from '../health/consent';
import { ApiError } from './api';
import { clearLeftovers } from './leftovers';
import { appNow } from '../device/clock';

// Accounts and cloud backup (build 22). The phone's store stays the source of truth: every
// workout saves on the phone first and is backed up a few seconds later, or when the internet is
// back. A backup pulls what changed on other phones, merges it (mergeData: the newest version of
// each workout wins), then sends what this phone changed.
//
// Kept under one key: { session, owner, marks, cursor, last }.
//   session  the login: { access, refresh, exp, user }
//   owner    whose data is on this phone. Another account's data is set aside, never mixed in.
//   marks    what the backup already has: { p: profile, w: { id: workout } } as short hashes
//   cursor   server time of the newest row this phone has seen
//   last     when everything was last backed up
export const ACCOUNT_KEY = 'kinbar.account.v1';
const asideKey = (uid) => `liftlog.v1.of.${uid}`;
const PAGE = 500;
const BATCH = 100;
const OVERLAP = 2 * 60 * 1000; // re-read the last two minutes, in case two phones wrote at once
const WAIT = 4000;
const RESTORE = 100; // workouts at a time while coming back on a new phone
const IDS = 1000;
const RETRY = [15000, 60000, 300000];

const sigs = new WeakMap(); // the store replaces documents, never edits them, so this is safe
function sig(doc) {
  if (!doc || typeof doc !== 'object') return '0';
  let s = sigs.get(doc);
  if (!s) {
    const text = JSON.stringify(doc);
    let a = 5381;
    let b = 52711;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      a = (a * 33) ^ c;
      b = (b * 31) ^ c;
    }
    s = `${text.length.toString(36)}.${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`;
    sigs.set(doc, s);
  }
  return s;
}

// Delete everything, in a way the backup follows: every workout leaves a delete record.
export function wipedData(data, now) {
  const del = { ...(data.del || {}) };
  for (const [id, s] of Object.entries(data.sessions || {})) del[id] = Math.max(now, (s && s.updated) || 0);
  return { profile: {}, sessions: {}, del };
}

export function createAccount({ store, storage, api, google, now = () => appNow(), auto = true }) {
  let meta = { session: null, owner: null, marks: { w: {} }, cursor: null, last: 0 };
  let loaded = false;
  let syncing = false;
  let error = null; // 'offline' | 'auth' | 'other'
  let timer = null;
  let tries = 0;
  let run = null; // the backup under way
  let refreshing = null;
  let gen = 0; // goes up at log in / log out, so an old backup can't write into a new account
  let writes = Promise.resolve();
  let rest = null; // a restore under way: { at, got, newest }. Backups wait for it.
  const listeners = new Set();
  let snap = null;

  const emit = () => {
    snap = {
      loaded,
      user: meta.session ? meta.session.user : null,
      last: meta.last || 0,
      syncing,
      error,
    };
    listeners.forEach((fn) => fn());
  };
  const save = () => {
    const text = JSON.stringify(meta);
    writes = writes.then(() => storage.setItem(ACCOUNT_KEY, text)).catch(() => {});
    return writes;
  };
  emit();

  async function load() {
    try {
      const m = parse(await storage.getItem(ACCOUNT_KEY));
      if (m) meta = { ...meta, ...m, marks: { ...(m.marks || {}), w: { ...((m.marks || {}).w || {}) } } };
    } catch {
      // Unreadable: the lifter logs in again. Workouts are in the store, not here.
    }
    loaded = true;
    emit();
    if (meta.session) later(1000);
  }

  async function token() {
    const s = meta.session;
    if (!s) throw new ApiError('auth', 'Logged out');
    if (s.exp > now() + 60000) return s.access;
    if (!refreshing) {
      const g = gen;
      refreshing = api
        .refresh(s.refresh)
        .then(async (n) => {
          if (g !== gen) throw new ApiError('auth', 'Logged out');
          meta = { ...meta, session: { ...n, user: { ...s.user, ...n.user } } };
          await save();
          return n.access;
        })
        .finally(() => {
          refreshing = null;
        });
    }
    return refreshing;
  }

  // Everything in the account that changed since the cursor, in the store's shape.
  async function pull(tk, cursor) {
    const since = cursor ? new Date(Date.parse(cursor) - OVERLAP).toISOString() : null;
    const sessions = {};
    const del = {};
    let newest = cursor;
    for (let at = 0; ; at += PAGE) {
      const q = `select=id,doc,updated,deleted,changed_at${since ? `&changed_at=gte.${encodeURIComponent(since)}` : ''}&order=changed_at.asc,id.asc&limit=${PAGE}&offset=${at}`;
      const rows = (await api.select(tk, 'kinbar_workouts', q)) || [];
      for (const r of rows) {
        if (r.deleted) {
          del[r.id] = +r.updated || 0;
          delete sessions[r.id];
        } else if (r.doc) {
          sessions[r.id] = r.doc;
          delete del[r.id];
        }
        if (!newest || Date.parse(r.changed_at) > Date.parse(newest)) newest = r.changed_at;
      }
      if (rows.length < PAGE) break;
    }
    const [p] = (await api.select(tk, 'kinbar_profiles', 'select=doc,updated')) || [];
    return { data: { profile: p ? p.doc : null, pAt: p ? +p.updated || 0 : 0, sessions, del }, newest };
  }

  // Bring a pull into the phone's data. No awaits before the store changes, so nothing logged in
  // the meantime can be lost.
  function take({ data, newest }) {
    const mine = store.get();
    const next = normalize(keepHealthNo(mergeData(mine, data, now()), mine, data));
    const marks = { ...meta.marks, w: { ...meta.marks.w } };
    for (const [id, doc] of Object.entries(data.sessions)) if (next.sessions[id] === doc) marks.w[id] = sig(doc);
    for (const [id, at] of Object.entries(data.del)) if (next.del[id] === at) marks.w[id] = `d${at}`;
    if (data.profile && next.profile === data.profile) marks.p = sig(data.profile);
    meta = { ...meta, marks, cursor: newest || meta.cursor };
    return sameData(next, mine) ? Promise.resolve() : store.replaceAll(next, { quiet: true });
  }

  function changes() {
    const d = store.get();
    const rows = [];
    for (const [id, doc] of Object.entries(d.sessions)) {
      const m = sig(doc);
      if (doc && meta.marks.w[id] !== m) rows.push({ m, row: { id, doc, updated: Math.round(+doc.updated || 0), deleted: false } });
    }
    for (const [id, at] of Object.entries(d.del || {})) {
      const m = `d${at}`;
      if (!d.sessions[id] && meta.marks.w[id] !== m) rows.push({ m, row: { id, doc: null, updated: Math.round(+at || 0), deleted: true } });
    }
    const p = d.profile ? sig(d.profile) : null;
    return { rows, profile: p && p !== meta.marks.p ? { m: p, row: { doc: d.profile, updated: Math.round(+d.pAt || 0) } } : null };
  }
  const waiting = () => {
    const c = changes();
    return c.rows.length + (c.profile ? 1 : 0);
  };

  async function push(g) {
    const { rows, profile } = changes();
    if (profile) {
      await api.upsert(await token(), 'kinbar_profiles', 'user_id', [profile.row]);
      if (g !== gen) return;
      meta = { ...meta, marks: { ...meta.marks, p: profile.m } };
    }
    for (let i = 0; i < rows.length; i += BATCH) {
      const part = rows.slice(i, i + BATCH);
      await api.upsert(await token(), 'kinbar_workouts', 'user_id,id', part.map((x) => x.row));
      if (g !== gen) return;
      const w = { ...meta.marks.w };
      for (const x of part) w[x.row.id] = x.m;
      meta = { ...meta, marks: { ...meta.marks, w } };
    }
  }

  // One backup at a time. Resolves { ok, waiting }.
  function sync() {
    if (run) return run;
    if (!meta.session || rest) return Promise.resolve({ ok: false, waiting: 0 });
    clearTimeout(timer);
    timer = null;
    const g = gen;
    syncing = true;
    emit();
    run = (async () => {
      try {
        const got = await pull(await token(), meta.cursor);
        if (g !== gen) return { ok: false, waiting: 0 };
        await take(got);
        if (g !== gen) return { ok: false, waiting: 0 };
        await push(g);
        if (g !== gen) return { ok: false, waiting: 0 };
        error = null;
        tries = 0;
        const n = waiting();
        if (!n) meta = { ...meta, last: now() };
        await save();
        if (n) later(WAIT); // a set was logged while this ran
        return { ok: true, waiting: n };
      } catch (e) {
        if (g !== gen) return { ok: false, waiting: 0 };
        error = (e && e.kind) || 'other';
        // A token can die early (a changed clock, say): get a new one on the next try.
        if (error === 'auth' && meta.session && e.status === 401 && meta.session.exp > now()) {
          meta = { ...meta, session: { ...meta.session, exp: 0 } };
          if (tries < 1) error = 'offline';
        }
        await save();
        if (error !== 'auth') later(RETRY[Math.min(tries, RETRY.length - 1)]);
        tries++;
        return { ok: false, waiting: waiting() };
      }
    })().finally(() => {
      run = null;
      syncing = false;
      emit();
    });
    return run;
  }

  function later(ms) {
    if (!auto || !meta.session || rest) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      sync();
    }, ms);
  }
  // Every save on the phone: back up a few seconds after the last one.
  let last = store.get();
  store.subscribe(() => {
    const d = store.get();
    if (d === last) return;
    last = d;
    if (!run && waiting()) later(tries ? Math.max(WAIT, RETRY[0]) : WAIT);
  });

  // Put another account's data aside and bring back this one's, if this phone has it.
  async function own(uid) {
    if (meta.owner === uid) return;
    if (meta.owner) {
      await store.flush();
      await storage.setItem(asideKey(meta.owner), JSON.stringify(store.get()));
      const mine = parse(await storage.getItem(asideKey(uid)));
      await store.replaceAll(mine || emptyData(), { quiet: true });
    }
    meta = { ...meta, owner: uid, marks: { w: {} }, cursor: null, last: 0 };
  }

  // Someone back on a new phone: their plan first, so they can train, and which workouts there are.
  // { profile, pAt, dates, newest } or null when a plain login does.
  async function peek(session) {
    if (meta.owner === session.user.id && meta.cursor) return null; // this phone has it all already
    const [p] = (await api.select(session.access, 'kinbar_profiles', 'select=doc,updated')) || [];
    if (!p || !p.doc || !p.doc.plan) return null;
    const dates = [];
    let missing = 0;
    const here = meta.owner === session.user.id ? store.get().sessions : {};
    let newest = null;
    for (let at = 0; ; at += IDS) {
      const rows = (await api.select(session.access, 'kinbar_workouts', `select=id,deleted,changed_at&order=id.asc&limit=${IDS}&offset=${at}`)) || [];
      for (const r of rows) {
        if (!r.deleted) {
          dates.push(String(r.id).slice(0, 10));
          if (!here[r.id]) missing++;
        }
        if (!newest || Date.parse(r.changed_at) > Date.parse(newest)) newest = r.changed_at;
      }
      if (rows.length < IDS) break;
    }
    return missing ? { profile: p.doc, pAt: +p.updated || 0, dates, newest } : null;
  }

  // The rest of a login that found a plan: the newest workouts first, a page at a time. Resolves
  // { ok } or { error }; calling it again goes on where it stopped. onStep(workouts here so far).
  async function restore(onStep = () => {}) {
    const g = gen;
    const r = rest;
    if (!r) return { ok: true };
    try {
      for (let more = true; more; ) {
        const rows = (await api.select(await token(), 'kinbar_workouts', `select=id,doc,updated,deleted,changed_at&order=id.desc&limit=${RESTORE}&offset=${r.at}`)) || [];
        if (g !== gen || rest !== r) return { ok: false };
        const data = { profile: null, pAt: 0, sessions: {}, del: {} };
        for (const x of rows) {
          if (x.deleted) data.del[x.id] = +x.updated || 0;
          else if (x.doc) data.sessions[x.id] = x.doc;
        }
        await take({ data, newest: null });
        if (g !== gen || rest !== r) return { ok: false };
        r.at += rows.length;
        r.got += Object.keys(data.sessions).length;
        onStep(r.got);
        more = rows.length === RESTORE;
      }
    } catch (e) {
      return { error: (e && e.kind) || 'other' };
    }
    meta = { ...meta, cursor: r.newest || meta.cursor };
    await save();
    endRestore();
    return { ok: true };
  }
  // Done, or "Train now, get the rest later": the normal backup takes it from here. Without a
  // cursor it asks for everything, so nothing is missed.
  function endRestore() {
    if (!rest) return;
    rest = null;
    later(0);
  }

  // { ok } | { cancelled } | { error }. Data already on the phone joins the account. The account's
  // copy must arrive first: without it a returning lifter would be sent through setup again.
  //   code  { email, code }: log in with an emailed code instead of Google
  //   step  a plan in the account comes first ({ ok, back: { total, dates } }); restore() gets the rest
  async function login({ code, step } = {}) {
    const g = code ? {} : await google.signIn();
    if (g.cancelled) return { cancelled: true };
    if (g.error) return { error: g.error, code: g.code };
    try {
      const session = code ? await api.signInCode(code.email, code.code) : await api.signIn(g.idToken);
      const found = step ? await peek(session) : null;
      if (found) {
        gen++;
        await own(session.user.id);
        meta = { ...meta, session };
        rest = { at: 0, got: 0, newest: found.newest };
        await take({ data: { profile: found.profile, pAt: found.pAt, sessions: {}, del: {} }, newest: null });
        await save();
        error = null;
        tries = 0;
        emit();
        return { ok: true, email: session.user.email, back: { total: found.dates.length, dates: found.dates } };
      }
      const got = await pull(session.access, null);
      gen++;
      rest = null;
      await own(session.user.id);
      meta = { ...meta, session };
      await take(got);
      await save();
      error = null;
      tries = 0;
      emit();
      later(0);
      return step ? { ok: true, email: session.user.email } : { ok: true };
    } catch (e) {
      return { error: (e && e.kind) || 'other', code: (e && (e.status || e.message)) || '' };
    }
  }

  // The phone keeps its copy, tagged with its owner, behind the login screen.
  async function logout() {
    const s = meta.session;
    gen++;
    rest = null;
    clearTimeout(timer);
    meta = { ...meta, session: null };
    error = null;
    await save();
    emit();
    if (s) api.signOut(s.access).catch(() => {});
    await google.signOut();
  }

  // Deletes the login and the backup on the server, then the copy on this phone.
  async function remove() {
    try {
      await api.deleteAccount(await token());
    } catch (e) {
      return { error: (e && e.kind) || 'other' };
    }
    const uid = meta.owner;
    gen++;
    rest = null;
    clearTimeout(timer);
    await store.replaceAll(emptyData(), { quiet: true });
    if (uid) await storage.removeItem(asideKey(uid)).catch(() => {});
    await clearLeftovers(storage);
    meta = { session: null, owner: null, marks: { w: {} }, cursor: null, last: 0 };
    error = null;
    await save();
    emit();
    await google.revoke();
    return { ok: true };
  }

  return {
    load,
    login,
    restore,
    endRestore,
    // { ok } or { error }: send a login code to this address.
    sendCode: (email) => api.sendCode(email).then(() => ({ ok: true }), (e) => ({ error: (e && e.kind) || 'other' })),
    logout,
    remove,
    sync,
    // This account is being replaced by another one (test mode): no more backups from here.
    stop() {
      auto = false;
      gen++;
      clearTimeout(timer);
    },
    waiting,
    snapshot: () => snap,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
