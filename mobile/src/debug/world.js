// Test mode: a whole second phone inside the app. Its data, account, server, clock and "already
// seen" notes all live under keys that start with kinbar.test., so your real ones are never
// opened, changed or backed up while it is on. Switching it on or off restarts the app's code,
// so nothing of one side is left in memory on the other.
import Storage from 'expo-sqlite/kv-store';
import * as Notifications from 'expo-notifications';
import { reloadAppAsync } from 'expo';
import { createStore, getAppStore } from '../data';
import { createAccount } from '../account';
import { ACCOUNT_KEY } from '../account/account';
import { parse } from '../data/shape';
import { appNow, clockRate, clockState, realNow, setClock, toReal } from '../device/clock';
import { prefixed, setStoragePrefix } from '../device/storage';
import { setFakes } from '../device/seams';
import { cancelRestAlert } from '../device/restAlert';
import { getRestTimer, resetRestTimer } from '../workout/appRest';
import { resetFocus } from '../workout/nav';
import { SEEN_KEY } from '../home/seen';
import { AGE_KEY } from '../onboard/age';
import { createCloud } from './cloud';
import { note } from './log';

export const FLAG = 'kinbar.debug.on'; // '1' while test mode is on
export const PREFIX = 'kinbar.test.';
export const TEST_UID = 'test-lifter';
const box = prefixed(PREFIX);
const STATE = 'state';
const CLOUD = 'cloud';
const SNAPS = 'snaps'; // [{ id, name, at, made, auto }], newest first
const UNDO_KEEP = 6;
const DATA = 'liftlog.v1';

// { net, login, buy, uid, trial, clock, who, file }: the switches and what profile is loaded.
const FRESH = { net: 'ok', login: 'ok', buy: 'ok', uid: TEST_UID, trial: false, clock: null, who: 'Empty test profile' };
let st = { ...FRESH };
let on = false;
let store = null;
let account = null;
let cloud = null;
let live = null; // the running store's own storage, switched off when it is replaced
let snaps = [];
let screen = null; // { hide(), show() }: takes the app off the screen and puts it back
const subs = new Set();
const emit = () => subs.forEach((fn) => fn());

export const world = {
  isOn: () => on,
  state: () => st,
  store: () => store,
  account: () => account,
  cloud: () => cloud,
  snaps: () => snaps,
  attach: (s) => { screen = s; },
  subscribe(fn) {
    subs.add(fn);
    return () => subs.delete(fn);
  },
};
const saveState = () => box.setItem(STATE, JSON.stringify(st));
export async function setState(patch) {
  st = { ...st, ...patch };
  globalThis.__kinbarTrial = st.trial || undefined;
  await saveState();
  emit();
}

let cloudT = null;
const saveCloud = () => {
  clearTimeout(cloudT);
  cloudT = null;
  return cloud ? box.setItem(CLOUD, JSON.stringify(cloud.serialize())) : Promise.resolve();
};

// ---------- on and off ----------
export async function readFlag() {
  try {
    return (await Storage.getItem(FLAG)) === '1';
  } catch {
    return false; // when in doubt, the real app
  }
}

// Start the test side. The real store and account are never made in this run of the app.
export async function open() {
  on = true;
  setStoragePrefix(PREFIX);
  st = { ...FRESH, ...(parse(await box.getItem(STATE)) || {}) };
  globalThis.__kinbarTrial = st.trial || undefined;
  snaps = parse(await box.getItem(SNAPS)) || [];
  setClock(st.clock);
  blockNetwork();
  await wake();
}

async function wake() {
  const mine = { on: true };
  live = mine;
  const storage = {
    getItem: (k) => box.getItem(k),
    setItem: (k, v) => (mine.on ? box.setItem(k, v) : Promise.resolve()),
    removeItem: (k) => (mine.on ? box.removeItem(k) : Promise.resolve()),
    getAllKeys: () => box.getAllKeys(),
  };
  cloud = createCloud({
    saved: parse(await box.getItem(CLOUD)),
    mode: () => st,
    onChange: () => { if (mine.on && !cloudT) cloudT = setTimeout(saveCloud, 400); },
  });
  store = createStore({ storage });
  await store.load();
  account = createAccount({ store, storage, api: cloud.api, google: cloud.google });
  await account.load();
  setFakes({
    // A pretend Google Play: nothing is ever charged.
    buy: async (period) => {
      note('buy', `${period}: ${st.buy}`);
      return st.buy === 'ok' ? { ok: true } : st.buy === 'cancel' ? { cancelled: true } : {};
    },
    pickText: st.file ? async () => st.file : null,
  });
  emit();
}

// Everything running is saved and stopped; storage is then ours to change.
async function sleep() {
  if (screen) await screen.hide();
  if (!store) return;
  await store.flush();
  account.stop();
  await saveCloud();
  live.on = false;
}

// Take the app down, change what is stored, bring it back up.
export async function rebuild(change) {
  await sleep();
  try {
    if (change) await change();
  } finally {
    resetFocus();
    await wake();
    if (screen) await screen.show();
  }
}

// Change the running test data with the app off the screen, so no open page writes over it.
export async function edit(fn) {
  if (screen) await screen.hide();
  try {
    await fn(store);
    await store.flush();
  } finally {
    resetFocus();
    if (screen) await screen.show();
  }
}
// Move the clock only, for work that has just filled the time in between.
export async function moveTo(at) {
  moveClock(at);
  await setState({ clock: clockState() });
}

const reload = async (why) => {
  try {
    await reloadAppAsync(why);
    return true;
  } catch {
    return false;
  }
};

export async function enter() {
  if (screen) await screen.hide(); // half-typed sets are saved as the workout closes
  getRestTimer().stop();
  await cancelRestAlert();
  await getAppStore().flush();
  if (getAppStore().lastError()) {
    if (screen) await screen.show();
    throw new Error('Your real data could not be saved just now, so test mode stayed off.');
  }
  await Storage.setItem(FLAG, '1');
  return reload('Test mode on');
}
export async function exit() {
  await sleep();
  getRestTimer().stop();
  await cancelRestAlert();
  await cancelTests();
  await Storage.setItem(FLAG, '0');
  return reload('Test mode off');
}
// Start the app again as if the phone had killed it.
export async function restart() {
  if (store) await store.flush();
  await saveCloud();
  return reload('Restart');
}
async function cancelTests() {
  await Notifications.cancelScheduledNotificationAsync(`${PREFIX}kinbar-trial`).catch(() => {});
}

// Kinbar only talks to its server through fetch, and test mode uses the pretend one. This is the
// second lock: any other call out fails loudly. A dev server on this network still works.
function blockNetwork() {
  if (globalThis.__kinbarFetch || !globalThis.fetch) return;
  const real = globalThis.fetch;
  globalThis.__kinbarFetch = real;
  globalThis.fetch = (url, ...a) => {
    const u = String((url && url.url) || url);
    if (/^https?:\/\/(localhost|127\.|10\.|192\.168\.)/.test(u) || !/^https?:/.test(u)) return real(url, ...a);
    note('blocked', u.replace(/\?.*/, ''));
    return Promise.reject(new TypeError('Network request blocked: test mode'));
  };
}

// ---------- what is in the test profile ----------
export async function capture() {
  if (live && live.on) {
    await store.flush();
    await saveCloud();
  }
  return {
    data: store.get(),
    account: await box.getItem(ACCOUNT_KEY),
    seen: await box.getItem(SEEN_KEY),
    age: await box.getItem(AGE_KEY),
    cloud: await box.getItem(CLOUD),
    at: appNow(),
    rate: clockRate(),
    who: st.who,
    uid: st.uid,
    trial: st.trial,
  };
}
const put = (k, v) => (v == null ? box.removeItem(k) : box.setItem(k, v));

// Put a snapshot (or a ready-made lifter) in place of the test profile. at: null keeps the clock.
async function write(s) {
  await box.setItem(DATA, JSON.stringify(s.data));
  await put(ACCOUNT_KEY, s.account);
  await put(SEEN_KEY, s.seen);
  await put(AGE_KEY, s.age);
  await put(CLOUD, s.cloud);
  if (s.at !== undefined) moveClock(s.at, s.rate || 1);
  st = { ...st, who: s.who || st.who, uid: s.uid || TEST_UID, trial: !!s.trial, clock: clockState() };
  globalThis.__kinbarTrial = st.trial || undefined;
  await saveState();
  resetRestTimer(null);
  await cancelRestAlert();
}
export const load = (s) => rebuild(() => write(s));

// ---------- snapshots and undo ----------
const snapKey = (id) => `snap.${id}`;
const saveSnaps = () => box.setItem(SNAPS, JSON.stringify(snaps));
export async function saveSnap(name, { auto = false } = {}) {
  const s = await capture();
  const id = `${realNow().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  await box.setItem(snapKey(id), JSON.stringify(s));
  snaps = [{ id, name, at: s.at, who: s.who, auto }, ...snaps];
  const old = snaps.filter((x) => x.auto).slice(UNDO_KEEP);
  for (const x of old) await box.removeItem(snapKey(x.id));
  if (old.length) snaps = snaps.filter((x) => !old.includes(x));
  await saveSnaps();
  emit();
  return id;
}
export async function loadSnap(id) {
  const s = parse(await box.getItem(snapKey(id)));
  if (!s) throw new Error('That snapshot could not be read.');
  await load(s);
}
export async function dropSnap(id) {
  await box.removeItem(snapKey(id));
  snaps = snaps.filter((x) => x.id !== id);
  await saveSnaps();
  emit();
}
export const lastUndo = () => snaps.find((x) => x.auto) || null;
export async function undo() {
  const u = lastUndo();
  if (!u) return null;
  await loadSnap(u.id);
  await dropSnap(u.id);
  return u;
}
export async function reset() {
  await rebuild(async () => {
    for (const x of snaps) await box.removeItem(snapKey(x.id));
    for (const k of [DATA, ACCOUNT_KEY, SEEN_KEY, AGE_KEY, CLOUD, SNAPS, STATE, `liftlog.v1.of.${TEST_UID}`]) await box.removeItem(k);
    snaps = [];
    st = { ...FRESH };
    globalThis.__kinbarTrial = undefined;
    setClock(null);
    resetRestTimer(null);
    await cancelRestAlert();
    await saveState();
  });
}

// ---------- the clock ----------
function moveClock(at, rate = clockRate()) {
  const real = realNow();
  setClock(at == null || (Math.abs(at - real) < 500 && rate === 1) ? null : { at, real, rate });
}
export async function setRate(rate) {
  moveClock(appNow(), rate);
  await setState({ clock: clockState() });
  getRestTimer().adjust(0); // its notification moves along
}

// Going back in time with today's data: nothing may be newer than the new "now", or the next
// change to it would lose against the old copy in the backup.
export function capTimes(data, at) {
  const cap = (v) => (+v > at ? at : v);
  const sessions = {};
  for (const [id, d] of Object.entries(data.sessions || {})) {
    const x = { ...d };
    for (const f of ['updated', 'act', ...(d.live ? ['start'] : [])]) if (x[f]) x[f] = cap(x[f]);
    sessions[id] = x;
  }
  const del = Object.fromEntries(Object.entries(data.del || {}).map(([k, v]) => [k, cap(v)]));
  return { ...data, sessions, del, ...(data.pAt ? { pAt: cap(data.pAt) } : {}) };
}

// Move to `at` (ms, or null for the phone's own time) and draw the app again.
export async function travel(at) {
  const target = at == null ? realNow() : at;
  const back = target < appNow() - 1000;
  await rebuild(async () => {
    if (back) {
      const data = capTimes(store.get(), target);
      await box.setItem(DATA, JSON.stringify(data));
      const c = cloud.serialize();
      for (const u of Object.values(c.users)) {
        for (const r of [u.profile, ...Object.values(u.workouts)]) {
          if (!r) continue;
          r.updated = Math.min(r.updated, target);
          if (r.doc && r.doc.updated) r.doc = capTimes({ sessions: { x: r.doc } }, target).sessions.x;
        }
      }
      await box.setItem(CLOUD, JSON.stringify(c));
    }
    moveClock(at == null ? null : at, at == null ? 1 : clockRate());
    st = { ...st, clock: clockState() };
    await saveState();
  });
  const rest = getRestTimer();
  rest.tick();
  rest.adjust(0);
  await retimeReminder();
}

// The trial reminder is set for a pretend morning; keep it at that moment on the phone's clock.
async function retimeReminder() {
  try {
    const id = `${PREFIX}kinbar-trial`;
    const all = Notifications.getAllScheduledNotificationsAsync ? await Notifications.getAllScheduledNotificationsAsync() : [];
    const n = all.find((x) => x.identifier === id);
    if (!n || !(n.content.data && n.content.data.at)) return;
    const when = Math.max(realNow() + 5000, toReal(n.content.data.at));
    await Notifications.cancelScheduledNotificationAsync(id);
    await Notifications.scheduleNotificationAsync({
      identifier: id,
      content: { title: n.content.title, body: n.content.body, data: n.content.data },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(when), channelId: 'trial' },
    });
  } catch {
    // The reminder is only moved, never needed.
  }
}

// Celebrate again: Home plays its animation for a workout it hasn't shown yet.
export const forgetSeen = () => box.removeItem(SEEN_KEY);
export const readBox = box.getItem;
export const writeBox = box.setItem;
