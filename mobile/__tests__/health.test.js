import { likePhone, phone, start, stop } from '../test-utils/debug';
import { fakeCloud, fakeGoogle, memStorage } from '../test-utils/cloud';

jest.mock('expo-sqlite/kv-store', () => require('../test-utils/debug').mockStorage());
jest.mock('expo', () => ({ ...jest.requireActual('expo'), reloadAppAsync: jest.fn(async () => {}) }));
jest.setTimeout(120000);

// Health answers (2026-12-31): Kinbar asks before it saves any, a no saves none, and turning them
// off deletes them on the phone, in the backup and on other phones.
let D;
let s;
let opened;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const find = (id) => { const a = s.queryAllByTestId(id); return a.length ? a : s.queryAllByTestId(id, { includeHiddenElements: true }); };
const last = (id) => { const a = find(id); if (!a.length) throw new Error(`No ${id}`); return a.pop(); };
const has = (id) => find(id).length > 0;
const press = async (id, ms = 400) => { const el = last(id); await D.T.act(async () => { D.T.fireEvent.press(el); await wait(ms); }); };
const data = () => D.W.world.store().get();
const live = () => Object.values(data().sessions).filter((x) => x.live);
const on = async (tab, asked) => {
  await D.run('l-train');
  if (!asked) await D.run('e-ask');
  await D.T.act(async () => { D.T.fireEvent(last('tab-pager'), 'layout', { nativeEvent: { layout: { width: 390, height: 800 } } }); await wait(50); });
  await press(`tab-${tab}`);
};
beforeAll(async () => {
  likePhone();
  globalThis.__kinbarHealthOk = false;
  phone().clear();
  phone().set('kinbar.debug.on', '1');
  D = await start();
  s = D.T.screen;
  opened = jest.spyOn(require('react-native').Linking, 'openURL').mockImplementation(async () => {});
  await D.drive.waitFor('login', 8000);
});
afterAll(() => { globalThis.__kinbarHealthOk = true; stop(); });

test('the first start asks; Agree goes on to readiness, and it is asked once', async () => {
  await on('Workout');
  expect(data().profile.health).toBeUndefined();
  await press('wk-p-start');
  expect(has('health-ask')).toBe(true);
  await press('health-policy');
  expect(opened).toHaveBeenLastCalledWith('https://kinbar.app/health-privacy.html');
  expect(live()).toHaveLength(0);
  await press('health-yes');
  expect(has('health-ask')).toBe(false);
  expect(has('feel-sheet')).toBe(true);
  expect(data().profile.health.ok).toBe(true);
  await press('feel-close');
  await press('wk-p-start');
  expect(has('health-ask')).toBe(false);
  await press('feel-start', 900);
  expect(live()[0].rd).toEqual({ sl: 4, so: 4, en: 4 });
});

test('closing the question starts nothing and decides nothing', async () => {
  await on('Workout');
  await press('wk-p-start');
  await press('health-ask-dim');
  expect(has('feel-sheet')).toBe(false);
  expect(live()).toHaveLength(0);
  expect(data().profile.health).toBeUndefined();
  await press('wk-p-start');
  expect(has('health-ask')).toBe(true);
});

test('Not now goes straight to the workout, saves no answers and never asks at Start again', async () => {
  await on('Workout');
  await press('wk-p-start');
  await press('health-no', 1200);
  expect(has('workout-session')).toBe(true);
  expect(live()).toHaveLength(1);
  expect(live()[0].rd).toBeUndefined();
  expect(data().profile.health.ok).toBe(false);
  for (const f of ['ready', 'feelSkip', 'pain', 'painLog']) expect(data().profile).not.toHaveProperty(f);
  expect(require('../src/workout/FeelSheet').shouldAskFeel({ prog: () => ({ kinbar: true }), __data: data })).toBe(false);
});

test('the pain check asks first: Not now closes it, Agree opens it', async () => {
  await on('Home');
  await press('pain-row');
  expect(has('pain-check')).toBe(false);
  await press('health-no');
  expect(has('health-ask') || has('pain-check')).toBe(false);
  await press('pain-row');
  await press('health-yes');
  expect(has('pain-check')).toBe(true);
});

test('the switch in Settings: off deletes the answers, on asks again', async () => {
  await on('Workout', true);
  await D.run('e-p3');
  expect(data().profile.pain).toBeTruthy();
  await press('pain-back');
  await press('tab-More');
  await press('more-settings');
  expect(last('set-health').props.accessibilityState.checked).toBe(true);
  await press('set-health');
  expect(data().profile.health.ok).toBe(true); // nothing before the answer
  await press('health-off-yes');
  expect(data().profile).not.toHaveProperty('pain');
  expect(data().profile).not.toHaveProperty('painLog');
  expect(Object.values(data().sessions).filter((x) => x.rd)).toHaveLength(0);
  expect(last('set-health').props.accessibilityState.checked).toBe(false);
  await press('set-health');
  expect(data().profile.health.ok).toBe(false);
  await press('health-yes');
  expect(last('set-health').props.accessibilityState.checked).toBe(true);
});

test('the privacy links open the policy', async () => {
  await press('settings-account');
  await press('account-privacy');
  expect(opened).toHaveBeenLastCalledWith('https://kinbar.app/privacy.html');
});

describe('the backup', () => {
  const { createStore } = require('../src/data/store');
  const { createAccount } = require('../src/account/account');
  let t = Date.parse('2026-12-02T18:00:00Z');
  const now = () => (t += 1000);
  const { healthPatch } = require('../src/health/consent');
  const device = async (cloud, uid) => {
    const storage = memStorage();
    const store = createStore({ storage, now });
    await store.load();
    const account = createAccount({ store, storage, api: cloud.api, google: fakeGoogle(uid), auto: false, now });
    await account.load();
    await account.login();
    return { store, account, storage };
  };
  const answers = { pain: { 'knee-R': { n: 3 } }, painLog: [{ d: '2026-12-01', k: 'knee-R', l: 6 }], ready: { date: '2026-12-02', sl: 2, so: 2, en: 2 }, feelSkip: '2026-12-01' };
  const w = (at) => ({ date: '2026-12-02', ex: { Squat: [{ w: 100, r: 5 }] }, rd: { sl: 2, so: 2, en: 2 }, updated: at });
  const clean = (x) => { expect(JSON.stringify(x)).not.toMatch(/"(rd|pain|painLog|ready|feelSkip)"/); };

  test('off empties the backup and the other phone, and an older or offline phone can’t bring them back', async () => {
    const cloud = fakeCloud();
    const a = await device(cloud, 'ann');
    await a.store.putProfile({ unit: 'kg', plan: { kind: 'off' }, ...healthPatch(true, now()), ...answers });
    await a.store.putSession('s1', w(now()));
    await a.account.sync();
    expect(JSON.stringify(cloud.users.ann)).toMatch(/"rd"/);
    const b = await device(cloud, 'ann');
    expect(b.store.get().sessions.s1.rd).toBeTruthy();

    await a.store.putProfile(healthPatch(false, now()));
    // b, offline meanwhile, changes its profile later and logs one more workout with answers.
    await b.store.putProfile({ bw: 90 });
    await b.store.putSession('s2', w(now()));
    await a.account.sync();
    clean(cloud.users.ann);
    await b.account.sync();
    await a.account.sync();
    await b.account.sync();
    for (const x of [cloud.users.ann, a.store.get(), b.store.get()]) clean(x);
    expect(b.store.get().profile).toMatchObject({ bw: 90, health: { ok: false } });
    expect(b.store.get().sessions.s1.ex.Squat[0]).toEqual({ w: 100, r: 5 }); // the training stays
    expect(b.store.get().sessions.s2).toBeTruthy();
    await a.store.restoreSession('s3', w(now())); // an Undo
    clean(a.store.get());
  });

  test('delete account leaves nothing of the lifter on the phone or the server', async () => {
    const cloud = fakeCloud();
    const a = await device(cloud, 'ann');
    a.storage.getAllKeys = async () => ['liftlog.v1', 'liftlog.v1.unreadable.5', 'kinbar.homeSeen.v1', 'kinbar.histSeen.v1', 'kinbar.age18.v1'];
    for (const k of ['liftlog.v1.unreadable.5', 'kinbar.homeSeen.v1', 'kinbar.histSeen.v1']) await a.storage.setItem(k, 'x');
    await a.store.putProfile({ unit: 'kg', ...healthPatch(true, now()), ...answers });
    await a.store.putSession('s1', w(now()));
    await a.account.sync();
    expect(await a.account.remove()).toEqual({ ok: true });
    expect(cloud.users.ann).toBeUndefined();
    for (const k of ['liftlog.v1.unreadable.5', 'kinbar.homeSeen.v1', 'kinbar.histSeen.v1']) expect(await a.storage.getItem(k)).toBeNull();
    expect(a.store.get()).toMatchObject({ profile: null, sessions: {} });
  });
});
