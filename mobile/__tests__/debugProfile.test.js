import { likePhone, phone, start, stop } from '../test-utils/debug';

jest.mock('expo-sqlite/kv-store', () => require('../test-utils/debug').mockStorage());
jest.mock('expo', () => ({ ...jest.requireActual('expo'), reloadAppAsync: jest.fn(async () => {}) }));
jest.setTimeout(60000);
beforeAll(likePhone);
afterAll(stop);

const real = () => Object.fromEntries([...phone()].filter(([k]) => !/^kinbar\.(test\.|debug\.on)/.test(k)));
const day = (n) => new Date(Date.now() - n * 864e5);
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Someone's own phone: logged in, a program of an older kind, three workouts, one just running.
function mine() {
  const sessions = {};
  for (const n of [9, 5, 2]) sessions[`${iso(day(n))}_A`] = { date: iso(day(n)), s: 'A', dn: 'Mine', ex: { Squat: [{ w: '181.5', r: '4', e: '8' }] }, start: +day(n), end: +day(n) + 36e5, updated: +day(n) + 36e5, note: 'my own note' };
  sessions[`${iso(day(0))}_A`] = { date: iso(day(0)), s: 'A', dn: 'Mine', live: true, start: Date.now() - 6e5, updated: Date.now() - 1e5, ex: { Squat: [{ w: '182.5', r: '3', e: '8' }] } };
  const profile = { unit: 'kg', start: iso(day(9)), maxes: { Squat: '205', Bench: '130', Deadlift: '230' }, program: { name: 'Mine', days: [{ k: 'A', n: 'Mine', ex: [{ n: 'Squat', sets: 3, reps: '4', rpe: 8 }] }] } };
  phone().clear();
  phone().set('liftlog.v1', JSON.stringify({ profile, sessions, pAt: +day(9), del: {} }));
  phone().set('kinbar.account.v1', JSON.stringify({ session: { access: 'real-access', refresh: 'real-refresh', exp: Date.now() + 1e10, user: { id: 'me', email: 'me@example.test', name: 'Me' } }, owner: 'me', marks: { w: {} }, cursor: null, last: 5 }));
  phone().set('kinbar.age18.v1', '1');
  phone().set('kinbar.homeSeen.v1', 'seen-one');
}

test('your real data is the same, to the byte, after a lifter, 12 weeks, a restart and leaving', async () => {
  mine();
  let D = await start();
  await D.drive.waitFor('tab-Home', 8000);
  expect(D.W.world.isOn()).toBe(false);
  expect(D.drive.has('debug-tag')).toBe(false);
  await D.W.enter();
  expect(D.expo.reloadAppAsync).toHaveBeenCalled();
  const before = real();
  expect(before['liftlog.v1']).toContain('my own note');
  const calls = globalThis.__realFetch.mock.calls.length;

  D = await start(); // the app opens again, in test mode
  await D.drive.waitFor('login', 8000);
  expect(D.drive.has('debug-tag')).toBe(true);
  expect(JSON.stringify(D.W.world.store().get())).not.toContain('my own note');
  await D.run('l-train');
  expect((await D.run('a-w12')).bad).toBe(false);
  const trained = Object.keys(D.W.world.store().get().sessions).length;
  expect(trained).toBeGreaterThan(40);
  const now = D.clock.appNow();
  expect(now - Date.now()).toBeGreaterThan(70 * 864e5);
  await D.run('t-h');
  await D.A.restSpeed(60);
  await D.W.world.account().sync();
  await D.W.world.account().remove(); // "Delete account", in test mode
  await D.run('i-undo');

  D = await start(); // the phone killed it, no goodbye
  await D.drive.waitFor('tab-Home', 8000);
  expect(D.clock.appNow() - now).toBeGreaterThan(-6e4); // still the pretend date
  expect(Object.keys(D.W.world.store().get().sessions).length).toBe(trained);
  await D.W.exit();
  expect(real()).toEqual(before);
  expect(globalThis.__realFetch.mock.calls.length).toBe(calls); // nothing left the phone

  D = await start();
  await D.drive.waitFor('tab-Home', 8000);
  expect(D.W.world.isOn()).toBe(false);
  expect(D.clock.clockState()).toBe(null);
  const { getAppStore } = require('../src/data');
  expect(getAppStore().get().sessions).toEqual(JSON.parse(before['liftlog.v1']).sessions);
  expect(real()['kinbar.account.v1']).toContain('real-access');
});

test('in test mode nothing can reach the internet, not even by accident', async () => {
  mine();
  phone().set('kinbar.debug.on', '1');
  const D = await start();
  await D.drive.waitFor('login', 8000);
  const calls = globalThis.__realFetch.mock.calls.length;
  await expect(fetch('https://ufbjfehthmminwimdyss.supabase.co/rest/v1/kinbar_workouts')).rejects.toThrow('blocked: test mode');
  expect(globalThis.__realFetch.mock.calls.length).toBe(calls);
  // The pretend server answers, and fails when told to.
  await D.run('l-train');
  expect(await D.W.world.account().sync()).toEqual({ ok: true, waiting: 0 });
  await D.W.setState({ net: 'offline' });
  await D.W.world.store().putProfile({ bw: '94' });
  expect((await D.W.world.account().sync()).ok).toBe(false);
  expect(D.W.world.account().snapshot().error).toBe('offline');
});

test('going back in time: restore the snapshot, or only move the clock', async () => {
  phone().clear();
  phone().set('kinbar.debug.on', '1');
  const D = await start();
  await D.drive.waitFor('login', 8000);
  await D.run('l-train');
  const t0 = D.clock.appNow();
  const n0 = Object.keys(D.W.world.store().get().sessions).length;
  await D.run('a-w4');
  const n1 = Object.keys(D.W.world.store().get().sessions).length;
  expect(n1).toBeGreaterThan(n0 + 8);
  const target = t0 + 36e5;
  const s = D.A.snapBefore(target);
  expect(s.at).toBeLessThanOrEqual(target);
  // Only the clock: every workout stays, and none was "changed" later than now.
  await D.A.jump(target);
  const d = D.W.world.store().get();
  expect(Object.keys(d.sessions)).toHaveLength(n1);
  expect(Math.max(...Object.values(d.sessions).map((x) => x.updated))).toBeLessThanOrEqual(target);
  expect(await D.W.world.account().sync()).toEqual({ ok: true, waiting: 0 });
  await D.run('i-undo');
  expect(D.clock.appNow()).toBeGreaterThan(t0 + 27 * 864e5);
  // The snapshot: back to how it was.
  await D.A.jump(target, { from: s.id });
  expect(Object.keys(D.W.world.store().get().sessions)).toHaveLength(n0);
  expect(Math.abs(D.clock.appNow() - target)).toBeLessThan(5000);
});

test('the menu: hold the build number, search, favourites, used last, report', async () => {
  phone().clear();
  phone().set('kinbar.debug.on', '1');
  const D = await start();
  await D.drive.waitFor('login-build-hold', 8000);
  D.drive.findAll('login-build-hold').find((p) => p.onLongPress).onLongPress();
  await D.drive.waitFor('debug-home');
  await D.drive.type('debug-search', 'taper week');
  await D.drive.waitFor('debug-star-l-taper');
  await D.drive.press('debug-star-l-taper');
  await D.drive.press('debug-i-l-taper');
  await D.drive.waitFor('tab-Home', 8000);
  D.ui.set({ open: true });
  await D.drive.waitFor('debug-home');
  expect(D.drive.findAll('debug-i-l-taper').filter((p) => p.onPress && p.accessibilityRole).length).toBeGreaterThanOrEqual(2);
  D.log.note('tap', 'me@example.test token: abc123');
  const text = require('../src/debug/report').report();
  expect(text).toContain('build 27');
  expect(text).toContain('lifter “Taper week”');
  expect(text).toMatch(/Last \d+ things done/);
  expect(text).not.toMatch(/@|abc123/);
  // Inspect: today's plan with a reason for each weight, and how each max came about.
  const I = require('../src/debug/inspect');
  const plan = I.todayPlan();
  expect(plan.rows.length).toBeGreaterThan(1);
  expect(plan.rows.every((r) => r.why && r.weight)).toBe(true);
  expect(I.maxes().map((m) => m.name)).toEqual(['Squat', 'Bench press', 'Deadlift']);
});
