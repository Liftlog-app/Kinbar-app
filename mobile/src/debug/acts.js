// What the debug menu does. Every action that changes the test profile saves a snapshot first
// (Undo), goes through the app's own code, and says in one line what happened.
import { createCoach } from '../coach';
import { emptyData } from '../data/shape';
import { appNow, realNow } from '../device/clock';
import { painPatch } from '../coach/pain';
import { healthPatch } from '../health/consent';
import { homeModel } from '../home/today';
import { attemptsModel } from '../meet/model';
import { weeksOut, addDays, mondayOf } from '../plan/rules';
import { planOf } from '../plan/view';
import { changePatch } from '../plan/settings';
import { isOwn, rawWeek } from '../program/own';
import { addRoutine } from '../routines/logic';
import { feelPatch } from '../workout/FeelSheet';
import { getRestTimer } from '../workout/appRest';
import { openFocus, focusNow } from '../workout/nav';
import { localUnit } from '../onboard/Onboarding';
import { createCloud } from './cloud';
import { at, bench, makeLifter } from './lifters';
import { logNext, nextSession, rng, trainDay, trainUntil } from './sim';
import * as W from './world';
import { follow, has, pause, press, tabNow, testIDs, waitFor } from './drive';
import { resolve } from './goto';

const { world, TEST_UID } = W;
export const coachNow = (now = appNow) => {
  const c = createCoach({ now });
  c.set({ data: world.store().get(), view: { tab: 'home', date: c.iso(c.today()), k: null, W: null } });
  return c;
};
const today = () => coachNow().iso(new Date(appNow()));
const isoReal = () => { const c = createCoach({ now: realNow }); return c.iso(c.today()); };
const data = () => world.store().get();
export class Say extends Error {} // a plain sentence for the person, not a fault

// Progress lines for the slow ones: "Training… 40%".
let tell = () => {};
export const onProgress = (fn) => { tell = fn || (() => {}); };

export async function undoPoint(name) {
  await W.saveSnap(name, { auto: true });
}

// ---------- lifters ----------
const session = (uid) => ({ access: `test:${uid}`, refresh: `test:${uid}`, exp: realNow() + 100 * 365 * 864e5, user: { id: uid, email: `${uid}@test.invalid`, name: 'Test lifter' } });
// A lifter as a test profile: logged in, everything backed up in the pretend cloud.
export function snapOf(made, { out = false, age = true, trial = false } = {}) {
  const c = createCloud({ saved: null, mode: () => ({ net: 'ok' }) });
  if (made.data && made.data.profile) c.fill(TEST_UID, made.data);
  return {
    data: out ? emptyData() : made.data,
    account: out ? null : JSON.stringify({ session: session(TEST_UID), owner: TEST_UID, marks: { w: {} }, cursor: null, last: 0 }),
    seen: null,
    age: age ? '1' : null,
    cloud: JSON.stringify(c.serialize()),
    ...(made.at ? { at: made.at } : {}),
    who: made.who,
    trial,
  };
}
const kept = new Map(); // made once, then quick
export async function lifter(id, unit = localUnit()) {
  const day = isoReal();
  const key = `${id}|${unit}|${day}`;
  if (!kept.has(key)) {
    let n = 0;
    tell('Making this lifter…');
    const made = await makeLifter(id, { today: day, unit, onStep: (d, p) => { if (++n % 8 === 0) tell(p != null ? `Training… ${Math.round(p * 100)}%` : `Training… ${n} workouts`); } });
    kept.set(key, made);
  }
  return kept.get(key);
}
export async function loadLifter(id, opts) {
  const made = await lifter(id);
  await undoPoint(`Load “${made.who}”`);
  await W.load(snapOf(made, opts));
  return `${made.who} is loaded.`;
}
const loggedOut = (o = {}) => ({ ...snapOf({ who: 'Logged out' }, { out: true, ...o }) });

// Some things only make sense with a plan running: load one if there isn't.
async function needPlan(kind) {
  const p = data().profile || {};
  const plan = planOf(p);
  const ok = kind === 'meet' ? plan && plan.kind === 'meet' && plan.meet > today() : kind === 'kinbar' ? !!plan : !!p.program;
  if (ok) return false;
  await W.load(snapOf(await lifter('train')));
  return true;
}

// ---------- go to ----------
export async function goTo(page) {
  if (page.ended) throw new Error('A preview, not a page');
  const never = !page.need || !page.need(data());
  const starts = page.path.some((s) => s === 'wk-p-start' || s === 'wk-free');
  globalThis.__kinbarEmail = page.email || undefined;
  if (never) {
    const snap = page.who === 'out' ? loggedOut({ age: !page.age, trial: !!page.trial })
      : page.who === 'back' ? { ...snapOf(await lifter('train'), { out: true }), who: 'Back on a new phone' }
        : snapOf(await lifter(page.who), {});
    await undoPoint(`Go to ${page.title}`);
    await W.load(snap);
    if (page.who === 'out') await W.setState({ login: 'ok', net: 'ok', uid: 'test-new' });
  } else {
    if (starts) await undoPoint(`Go to ${page.title}`);
    await W.rebuild();
  }
  await walk(page.path);
  return null;
}
async function walk(path) {
  const ids = (id) => has(id);
  ids.list = testIDs;
  await follow(path.map((s) => (s === 'paused' ? async () => { await pause(300); await press(resolve(s, data(), ids)); } : s)));
}
export const home = () => walk(['tab-Home']);

// ---------- time travel ----------
const step = (fn) => () => { const d = new Date(appNow()); fn(d); return d.getTime(); };
function program() {
  const p = data().profile || {};
  if (!p.program) throw new Say('There is no plan yet. Load a lifter first.');
  return p;
}
export function meetDate() {
  const p = data().profile || {};
  const m = isOwn(p.program) ? p.program.meet : (planOf(p) || {}).meet;
  if (!m) throw new Say('This plan has no meet. Load “Meet in 5 weeks” or “Meet 20 weeks away” first.');
  return m;
}
export function nextBlock() {
  const p = program();
  const t = today();
  if (isOwn(p.program)) {
    const wk = rawWeek(coachNow());
    let end = 0;
    for (const b of p.program.blocks) {
      end += +b.weeks || 1;
      if (wk <= end) return at(addDays(mondayOf(t), 7 * (end - wk + 1)), 8);
    }
    throw new Say('Your program is finished: there is no next block.');
  }
  const plan = planOf(p);
  if (!plan) throw new Say('There is no plan yet. Load a lifter first.');
  const N = plan.weeks.length;
  const r = weeksOut(plan.start, t) - 1;
  if (plan.kind === 'meet' && r >= N - 1) throw new Say('This is the last block. Try the day after the meet.');
  const cur = r % N;
  for (let i = 1; i <= N; i++) {
    const j = cur + i;
    if (j >= N && plan.kind === 'meet') break;
    if (plan.weeks[j % N].block !== plan.weeks[cur].block) return at(addDays(mondayOf(t), 7 * i), 8);
  }
  throw new Say('This plan has only one block left.');
}
export function nextSessionAt() {
  program();
  const t = today();
  const now = nextSession(world.store(), at(t, 6));
  const n = nextSession(world.store(), at(addDays(t, 1), 6), now && now.date === t ? now.k : undefined);
  if (!n) throw new Say('Nothing is planned in the next 4 weeks.');
  return at(n.date, 17);
}
export const JUMPS = [
  ['h', '1 hour later', step((d) => d.setTime(d.getTime() + 36e5))],
  ['d', '1 day later', step((d) => d.setDate(d.getDate() + 1))],
  ['w', '1 week later', step((d) => d.setDate(d.getDate() + 7))],
  ['session', 'Next session', nextSessionAt],
  ['block', 'Next block', nextBlock],
  ['before', '1 day before the meet', () => at(addDays(meetDate(), -1))],
  ['meet', 'Meet day', () => at(meetDate(), 7)],
  ['after', 'Day after the meet', () => at(addDays(meetDate(), 1))],
];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const two = (n) => String(n).padStart(2, '0');
export const when = (ms) => {
  const d = new Date(ms);
  return `${DAYS[d.getDay()]} ${MON[d.getMonth()]} ${d.getDate()} ${d.getFullYear()}, ${two(d.getHours())}:${two(d.getMinutes())}`;
};
// Before going back: the newest snapshot from that moment or earlier, if there is one.
export function snapBefore(target) {
  return world.snaps().filter((s) => s.at <= target + 6e4).sort((a, b) => b.at - a.at)[0] || null;
}
export const goesBack = (target) => (target == null ? realNow() : target) < appNow() - 1000;
// target: ms, or null for the phone's own time. from: a snapshot to bring back on the way.
export async function jump(target, { from } = {}) {
  const tab = tabNow();
  const open = focusNow().open;
  await undoPoint(`Jump to ${target == null ? 'now' : when(target)}`);
  if (from) await W.loadSnap(from);
  await W.travel(target);
  if (tab && tab !== 'Home') await walk([`tab-${tab}`]).catch(() => {});
  if (open && coachNow().liveSess()) openFocus();
  return `It is now ${when(appNow())}.`;
}

// ---------- the rest timer ----------
export async function restSpeed(rate) {
  await W.setRate(rate);
  return rate === 1 ? 'Time runs at normal speed.' : `Time runs ${rate}x as fast, rest timers too.`;
}
export function finishRest() {
  const r = getRestTimer();
  const left = r.get();
  if (!left.end || left.end <= appNow()) throw new Say('No rest timer is running. Log a set first.');
  r.adjust(-Math.max(0, (left.end - appNow()) / 1000 - 1));
  return 'Rest ends in a second.';
}

// ---------- auto-train ----------
const seed = () => rng(Math.floor(realNow()) % 1e6);
async function reopen() {
  await waitFor('tab-Workout');
  await press('tab-Workout');
  openFocus();
}
// Log sets in the workout that is open (or today's, started now).
export async function autoSets(how, whole) {
  await undoPoint(whole ? 'Finish the lift' : 'Finish the set');
  await needPlan();
  let n = 0;
  let name = '';
  await W.edit(async (store) => {
    let live = coachNow().liveSess();
    if (!live) {
      const due = nextSession(store, at(today(), 6));
      if (!due || due.date !== today()) throw new Say('No workout is running and none is planned today. Jump to the next session first.');
      await trainDay(store, appNow(), { k: due.k, stop: 0 });
      live = coachNow().liveSess();
    }
    const rnd = seed();
    let only;
    for (let i = 0; i < 30; i++) {
      const r = await logNext(store, coachNow(), { how, rnd, only, now: appNow() });
      if (!r) break;
      n++;
      name = r.x.n;
      only = r.i;
      if (!whole) break;
    }
  });
  await reopen();
  if (!n) throw new Say('Every set is logged. Finish the workout.');
  return whole ? `${name}: ${n} ${n === 1 ? 'set' : 'sets'} logged.` : `One set of ${name.toLowerCase()} logged.`;
}
// The next set, tried and missed: the ones after it get lighter.
export async function missSet() {
  await undoPoint('Miss the set');
  let r = null;
  await W.edit(async (store) => { if (coachNow().liveSess()) r = await logNext(store, coachNow(), { how: 'plan', rnd: seed(), miss: true, now: appNow() }); });
  if (!r) throw new Say('Start a workout first, or log the sets that are left.');
  await reopen();
  return `One set of ${r.x.n.toLowerCase()} missed.`;
}
// Everything logged, not finished yet: the Finish button is next.
export async function everySet() {
  await W.edit(async (store) => {
    const r = await trainDay(store, appNow(), { k: nextSession(store, at(today(), 6)).k, rnd: rng(3), stop: 99 });
    await W.moveTo(r.t);
  });
  await reopen();
}
export async function autoWorkout(how, { early, stop } = {}) {
  await undoPoint('Finish the workout');
  await needPlan();
  let end = null;
  await W.edit(async (store) => {
    const live = coachNow().liveSess();
    const due = live ? null : nextSession(store, at(today(), 6));
    if (!live && !due) throw new Say('Nothing is planned in the next 4 weeks.');
    const start = live || due.date === today() ? appNow() : at(due.date, 17);
    end = await trainDay(store, start, { k: live ? undefined : due.k, how, rnd: seed(), all: true, early, stop });
    if (end) await W.moveTo(end.t + 6e4);
  });
  await home();
  return end && end.id ? 'Workout finished. Home shows the result.' : 'Nothing was logged, so there is no workout to save.';
}
export async function autoWeeks(how, n) {
  await undoPoint(`Train ${n} ${n === 1 ? 'week' : 'weeks'}`);
  await needPlan();
  let done = 0;
  await W.edit(async (store) => {
    const from = appNow();
    const end = new Date(from);
    end.setDate(end.getDate() + 7 * n);
    const c = coachNow();
    const until = c.iso(end);
    // On a copy: the phone saves once at the end, not after every workout.
    const b = await bench(store.get(), from);
    done = await trainUntil(b.store, from, until, { how, rnd: seed(), onStep: async (d, i) => { b.c.t = at(d, 20); if (i % 3 === 0) tell(`Training… ${i} workouts`); await pause(0); } });
    await store.replaceAll(b.store.get());
    await W.moveTo(end.getTime());
  });
  await home();
  return `${done} ${done === 1 ? 'workout' : 'workouts'} in ${n} ${n === 1 ? 'week' : 'weeks'}. It is now ${when(appNow())}.`;
}

// ---------- edge cases ----------
// The result you asked for, from a real workout: the same day is trained in different ways until
// the coaching code itself says so.
const RESULTS = {
  up: { who: 'train', how: ['strong'], is: (m) => m.state === 'done' && m.top.kind === 'gain' },
  same: { who: 'train', how: ['stalled', 'plan', 'hard'], is: (m) => m.state === 'done' && Object.values(m.done.gains).every((g) => !g) },
  down: { who: 'train', how: ['missed', 'hard'], is: (m) => m.state === 'done' && Object.values(m.done.gains).reduce((a, g) => a + g, 0) < 0 && m.top.kind !== 'gain' },
  record: { who: 'train', how: ['record'], is: (m) => m.state === 'record' },
  week: { who: 'last', how: ['plan', 'stalled', 'hard'], is: (m) => m.state === 'week' },
};
export async function resultOf(kind, unit) {
  const r = RESULTS[kind];
  const made = await lifter(r.who, unit);
  for (const how of r.how) {
    for (let s = 1; s <= 6; s++) {
      const b = await bench(made.data, made.at);
      const end = await trainDay(b.store, made.at, { how, rnd: rng(s * 17) });
      if (!end) continue;
      b.c.t = end.t + 6e4;
      if (r.is(homeModel(b.ready(), b.c.t))) return { data: b.store.get(), at: b.c.t, who: made.who };
      await pause(0);
    }
  }
  throw new Error(`No workout ended with “${kind}”.`);
}
export async function celebrate(kind) {
  tell('Training one workout…');
  const made = await resultOf(kind);
  await undoPoint(`Result: ${kind}`);
  await W.load(snapOf(made));
  await home();
  return null;
}
// Play Home's last celebration again.
export async function again() {
  const c = coachNow();
  const m = homeModel(c, appNow());
  if (!m.done) throw new Say('No workout was finished today. Pick one of the three below.');
  await W.rebuild(() => W.forgetSeen());
  await home();
  return null;
}

const patch = async (name, fn, path, kind = 'any') => {
  await undoPoint(name);
  await needPlan(kind);
  await W.edit(async (store) => { await store.putProfile(await fn(coachNow(), store)); });
  if (path) await walk(path);
};
const agreed = () => healthPatch(true, appNow()); // answers are only kept after a yes
// Nobody has asked this lifter about health answers yet.
export async function unasked() {
  await W.edit(async (store) => { const { health, ...p } = store.get().profile || {}; await store.setProfile(p); });
  return 'The next workout or pain check asks first.';
}
export async function pain(n, spot = 'knee-R') {
  await patch(`Pain ${n} of 5`, (c) => ({ ...agreed(), ...painPatch(c, { [spot]: n }) }), ['tab-Home', 'pain-row', '…pain-check'], 'kinbar');
  return null;
}
export async function feel(n) {
  await patch(`Readiness ${n}`, (c) => ({ ...agreed(), ...feelPatch(c.iso(c.today()), n) }), ['tab-Home'], 'kinbar');
  return n <= 2 ? 'Low readiness. Today is 1 RPE easier.' : n <= 3 ? 'A bit low. Today is half an RPE easier.' : 'High readiness. Today stays as planned.';
}
export async function moveMeet(weeks) {
  let text = '';
  await patch('Move the meet', (c) => {
    const t = c.iso(c.today());
    const from = c.__data().profile.plan.meet;
    let to = addDays(from, 7 * weeks);
    if (to <= t) to = addDays(from, 0) > addDays(t, 7) ? addDays(t, 7) : from;
    if (to === from) throw new Say('The meet is already this close.');
    text = `The meet moved from ${from} to ${to}.`;
    return changePatch(c, { kind: 'meet', meet: to }, t);
  }, ['tab-Workout', 'wk-p-edit', '…plan-screen'], 'meet');
  return text;
}
export async function bigThird() {
  await patch('Third attempt too high', (c) => {
    const pr = c.__data().profile;
    const m = attemptsModel(c, c.iso(c.today()));
    const l = m.lifts.find((x) => x.label === 'Squat');
    const st = c.unit() === 'lb' ? 5 : 2.5;
    const best = Math.max(l.best || 0, l.max || 0, l.att[2]);
    return { attempts: { meet: pr.plan.meet, mode: 'normal', edits: { Squat: [l.att[0], l.att[1], Math.ceil((best * 1.06) / st) * st] } } };
  }, null, 'meet');
  // Attempts open 3 weeks out.
  const m = meetDate();
  if (weeksOut(today(), m) > 3) await W.travel(at(addDays(m, -10)));
  await walk(['tab-Workout', 'wk-p-edit', '…plan-screen', 'plan-attempts', '…attempts-page']);
  return null;
}
// Three routines, one with weights of its own, as someone who trains freely now and then has them.
export async function routines() {
  await undoPoint('Three routines');
  await W.edit(async (store) => {
    const kg = (v) => (((store.get().profile || {}).unit || 'lb') === 'lb' ? Math.round((v * 2.2046) / 5) * 5 : v);
    const ex = (n, sets, reps, w) => ({ n, sets, reps, ...(w ? { kg: kg(w) } : {}) });
    const list = [
      ['Arms and shoulders', [ex('Lateral raise', 4, '12–20', 10), ex('Cable curl', 3, '10–15', 25), ex('Rope pushdown', 3, '10–15')]],
      ['Hotel gym', [ex('Goblet squat', 3, '8–12', 30), ex('Push-ups', 3, '10–20')]],
      ['Extra bench', [ex('Bench press', 5, '3–5'), ex('Barbell row', 3, '6–8')]],
    ];
    for (const [name, lifts] of list) await store.putProfile(addRoutine(store.get(), { name, ex: lifts }).patch);
  });
  return 'Three routines saved. Find them under Free session.';
}
export async function units(u) {
  await undoPoint(`Units: ${u}`);
  await W.edit((store) => store.setUnit(u));
  return `Everything is in ${u} now.`;
}
export async function halfway({ kill, midnight, who = 'train' } = {}) {
  const made = await lifter(who);
  const b = await bench(made.data, made.at);
  const day = b.ready().iso(new Date(made.at));
  const start = midnight ? at(day, 23, 40) : made.at;
  const r = await trainDay(b.store, start, { stop: 4 });
  b.c.t = midnight ? at(addDays(day, 1), 0, 10) : r.t;
  await undoPoint(midnight ? 'Workout past midnight' : 'App closed mid-workout');
  await W.load(snapOf({ data: b.store.get(), at: b.c.t, who: midnight ? 'Workout past midnight' : 'Halfway through a workout' }));
  if (kill) {
    await W.restart();
    return null;
  }
  await home();
  return midnight ? 'Started at 23:40, now it is 00:10. Go on with the workout and finish it.' : 'Halfway through a workout.';
}
export async function early() {
  await undoPoint('Finish early');
  const made = await lifter('train');
  await W.load(snapOf(made));
  await W.edit(async (store) => {
    const end = await trainDay(store, made.at, { stop: 5, early: true });
    await W.moveTo(end.t + 6e4);
  });
  await home();
  return 'Ended after 5 sets.';
}

// ---------- dates ----------
// The next time the clocks change where this phone is, or null.
export function clockChange(from = appNow()) {
  const d = new Date(from);
  d.setHours(12, 0, 0, 0);
  for (let i = 0; i < 370; i++) {
    const was = d.getTimezoneOffset();
    const day = d.getTime();
    d.setDate(d.getDate() + 1);
    if (d.getTimezoneOffset() !== was) return { night: day, forward: d.getTimezoneOffset() < was };
  }
  return null;
}
export function toClockChange() {
  const c = clockChange();
  if (!c) throw new Say('Clocks never change in this phone’s time zone.');
  const d = new Date(c.night);
  d.setHours(23, 30, 0, 0);
  return d.getTime();
}
export const toNewYear = () => new Date(new Date(appNow()).getFullYear(), 11, 31, 23, 50).getTime();

// ---------- the pretend server ----------
export async function net(mode) {
  await W.setState({ net: mode });
  const a = world.account();
  if (a && a.snapshot().user) a.sync();
  return null;
}
export async function failedBackup(mode) {
  if (!data().profile || !data().profile.program || !world.account().snapshot().user) await loadLifter('train');
  await W.edit(async (store) => { await store.putProfile({ dbg: realNow() % 1000 }); }); // something to back up
  await W.setState({ net: mode });
  world.account().sync();
  await walk(['tab-More', 'more-settings', '…settings-page', 'settings-account', '…account-page']);
  return null;
}
// The same workout changed on two phones: here a minute ago, there just now. The newest wins.
export async function conflict() {
  if (!Object.keys(data().sessions || {}).length || !world.account().snapshot().user) await loadLifter('train');
  await W.setState({ net: 'ok' });
  await world.account().sync();
  await undoPoint('Backup conflict');
  const [id, doc] = Object.entries(data().sessions).filter(([, d]) => !d.live && d.ex).sort(([, a], [, b]) => (a.date < b.date ? 1 : -1))[0];
  const change = (d, by, t) => {
    const ex = JSON.parse(JSON.stringify(d.ex));
    const first = Object.keys(ex)[0];
    ex[first][0].r = String(Math.max(1, +ex[first][0].r + by));
    return [{ ...d, ex, updated: t }, first, ex[first][0]];
  };
  const [there, n, s] = change(doc, 2, appNow());
  world.cloud().otherPhone(TEST_UID, ({ put }) => put({ id, doc: there, updated: there.updated, deleted: false }));
  const [here] = change(doc, 1, appNow() - 6e4);
  await W.edit((store) => store.putSession(id, here));
  await world.account().sync();
  const got = data().sessions[id].ex[n][0].r;
  return got === s.r ? `The other phone’s newer version won: ${n} ${s.w} × ${s.r} on ${doc.date}. That is right.` : `This phone kept ${n} × ${got}, but the other phone’s ${s.r} was newer. That is a bug.`;
}
export const FILES = [
  ['broken', 'Broken import file', { name: 'strong.csv', text: 'Date,Workout Name,Exercise Name\n"2026-13-45,???,"Squat\n\u0000\u0001' }],
  ['empty', 'Empty import file', { name: 'empty.csv', text: '' }],
  ['photo', 'Import file of another kind', { name: 'photo.jpg', text: '\u00ff\u00d8\u00ff\u00e0 JFIF not a table' }],
  ['big', 'Import file too big', { error: 'That file is too big to be a workout export.' }],
];
export async function badFile(id) {
  await undoPoint('Import file');
  if (!(data().profile || {}).program) await W.load(snapOf(await lifter('train')));
  await W.setState({ file: FILES.find(([k]) => k === id)[2] });
  await W.rebuild();
  await walk(['tab-More', 'more-settings', '…settings-page', 'settings-impx', '…import-export']);
  return 'Tap Strong, then Choose file: it opens this file.';
}
// A believable export from Strong: half a year of training that ended two weeks ago, with two lifts
// Kinbar doesn't know. bare: from an older Strong, which doesn't say whether it is kg or lb.
function strongText(bare) {
  const out = [`Date,Workout Name,Duration,Exercise Name,Set Order,${bare ? 'Weight' : 'Weight (kg)'},Reps,Distance,Seconds,Notes,Workout Notes,RPE`];
  const c = createCoach({ now: appNow });
  const end = addDays(c.iso(c.today()), -14);
  for (let i = 25; i >= 0; i--) {
    const f = (25 - i) / 25;
    [['Squat day', 'Squat (Barbell)', 140 + 25 * f, 'Incline DB press 30°', 24], ['Bench day', 'Bench Press (Barbell)', 95 + 12.5 * f, 'Machine crunch (cable)', 35], ['Pull day', 'Deadlift (Barbell)', 165 + 25 * f, 'Lat Pulldown (Cable)', 60]].forEach(([name, main, w, other, o], j) => {
      const at = `${addDays(end, -7 * i + 2 * j - 5)} 17:30:00,${name},1h 5m`;
      for (let k = 1; k <= 3; k++) out.push(`${at},${main},${k},${Math.round(w / 2.5) * 2.5},3,0,0,,,8`);
      for (let k = 1; k <= 3; k++) out.push(`${at},${other},${k},${o},10,0,0,,,`);
    });
  }
  return out.join('\n');
}
export async function strongFile(bare = false) {
  await W.setState({ file: { name: 'strong.csv', text: strongText(bare) } });
  await W.rebuild();
}
export async function openFile(bare) {
  await undoPoint('Import file');
  if (!(data().profile || {}).program) await W.load(snapOf(await lifter('train')));
  await strongFile(bare);
  await walk(['tab-More', 'more-settings', '…settings-page', 'settings-impx', '…import-export', 'impx-strong', 'impx-choose', '…import-page']);
  return null;
}

// ---------- account ----------
export async function account(kind) {
  const snap = kind === 'back' ? { ...snapOf(await lifter('train'), { out: true }), who: 'Back on a new phone' } : { ...loggedOut(), who: kind === 'new' ? 'New account' : 'Logged out' };
  await undoPoint(`Account: ${snap.who}`);
  await W.load(snap);
  await W.setState({ login: 'ok', net: 'ok', uid: kind === 'new' ? 'test-new' : TEST_UID });
  return kind === 'back' ? 'Log in with Google: your plan and workouts come back.' : 'Log in with Google: it starts a new account.';
}
export async function loginFails(mode) {
  await undoPoint('Failed login');
  await W.load(loggedOut());
  await W.setState({ login: mode });
  return mode === 'cancel' ? 'Tap Continue with Google: it acts as if you closed the window.' : 'Tap Continue with Google: it fails.';
}
