import { createStore } from '../src/data';
import { createAccount, wipedData } from '../src/account';
import { createApi } from '../src/account/api';
import { undelete } from '../src/transfer/model';
import { fakeCloud, fakeGoogle, memStorage } from '../test-utils/cloud';

// Accounts and backup (build 22): what logs offline goes up later, the newest version of each
// workout wins, and one account never sees another's data.
const T0 = Date.parse('2026-12-02T18:00:00Z');
beforeEach(() => jest.useFakeTimers({ now: T0 }));
afterEach(() => jest.useRealTimers());

async function phone(cloud, uid, storage = memStorage()) {
  const store = createStore({ storage, now: () => Date.now() });
  await store.load();
  const google = fakeGoogle(uid);
  const account = createAccount({ store, storage, api: cloud.api, google, auto: false });
  await account.load();
  return { store, account, google, storage };
}
const W = (w, at) => ({ date: '2026-12-02', ex: { Squat: [{ w, r: 5 }] }, updated: at });

test('data already on the phone moves into the account; a second phone gets it', async () => {
  const cloud = fakeCloud();
  const a = await phone(cloud, 'ann');
  await a.store.putProfile({ unit: 'kg', plan: { kind: 'off' } });
  await a.store.putSession('s1', W(100, T0));
  expect(await a.account.login()).toEqual({ ok: true });
  await a.account.sync();
  expect(cloud.users.ann.workouts.s1.doc.ex.Squat[0].w).toBe(100);
  expect(a.account.snapshot()).toMatchObject({ last: T0, error: null, user: { email: 'ann@test.invalid' } });
  expect(a.store.get().sessions.s1).toBeTruthy(); // the phone keeps its copy

  const b = await phone(cloud, 'ann');
  expect((await b.account.login()).ok).toBe(true);
  expect(b.store.get().sessions.s1.ex.Squat[0].w).toBe(100);
  expect(b.store.get().profile.plan.kind).toBe('off');
  await b.account.sync();
  cloud.log.length = 0;
  await b.account.sync();
  expect(cloud.log).toEqual([]); // nothing changed, nothing sent
});

test('offline sets are kept and go up later; the newest version wins; deletes travel', async () => {
  const cloud = fakeCloud();
  const a = await phone(cloud, 'ann');
  const b = await phone(cloud, 'ann');
  await a.account.login();
  await b.account.login();
  await a.store.putSession('s1', W(100, T0));
  await a.account.sync();
  await b.account.sync();
  cloud.offline(true);
  await a.store.putSession('s1', W(110, T0 + 5000));
  expect(await a.account.sync()).toEqual({ ok: false, waiting: 1 });
  expect(a.account.snapshot().error).toBe('offline');
  expect(a.store.get().sessions.s1.ex.Squat[0].w).toBe(110);
  cloud.offline(false);
  await b.store.putSession('s1', W(105, T0 + 1000)); // older edit on the other phone
  await b.account.sync();
  await a.account.sync();
  await b.account.sync();
  expect(b.store.get().sessions.s1.ex.Squat[0].w).toBe(110);
  jest.setSystemTime(T0 + 60000);
  await b.store.delSession('s1');
  await b.account.sync();
  await a.account.sync();
  expect(a.store.get().sessions.s1).toBeUndefined();
  // Undo brings it back everywhere.
  await b.store.restoreSession('s1', W(110, T0 + 5000));
  await b.account.sync();
  await a.account.sync();
  expect(a.store.get().sessions.s1.ex.Squat[0].w).toBe(110);
  expect(b.store.get().sessions.s1).toBeTruthy();
});

test('back on a new phone: the plan first, then every workout newest first; a cut connection goes on where it stopped', async () => {
  const cloud = fakeCloud();
  const a = await phone(cloud, 'ann');
  await a.store.putProfile({ unit: 'kg', plan: { kind: 'off' } });
  await a.account.login();
  const day = (i) => new Date(Date.parse('2026-01-01') + i * 864e5).toISOString().slice(0, 10);
  for (let i = 0; i < 250; i++) await a.store.putSession(`${day(i)}_A`, { ...W(100, T0 - 1000 + i), date: day(i) });
  await a.account.sync();
  await a.store.delSession(`${day(5)}_A`);
  await a.account.sync();

  const b = await phone(cloud, 'ann');
  const r = await b.account.login({ step: true });
  expect(r).toMatchObject({ ok: true, email: 'ann@test.invalid', back: { total: 249 } });
  expect(r.back.dates[0]).toBe('2026-01-01');
  expect(b.store.get().profile.plan.kind).toBe('off');
  expect(Object.keys(b.store.get().sessions)).toHaveLength(0);
  expect(await b.account.sync()).toEqual({ ok: false, waiting: 0 }); // backups wait
  const steps = [];
  cloud.cutAfter(2);
  expect(await b.account.restore((n) => steps.push(n))).toEqual({ error: 'offline' });
  expect(steps).toEqual([100]);
  expect(b.store.get().sessions[`${day(249)}_A`]).toBeTruthy(); // the newest is here first
  expect(b.store.get().sessions[`${day(0)}_A`]).toBeUndefined();
  cloud.offline(false);
  expect(await b.account.restore((n) => steps.push(n))).toEqual({ ok: true });
  expect(steps).toEqual([100, 200, 249]);
  expect(b.store.get().sessions).toEqual(a.store.get().sessions);
  cloud.log.length = 0;
  expect((await b.account.sync()).ok).toBe(true);
  expect(cloud.log).toEqual([]); // nothing to send back

  // Train now, get the rest later: the normal backup brings everything.
  const c = await phone(cloud, 'ann');
  await c.account.login({ step: true });
  await c.store.putSession('2026-12-02_B', W(120, T0));
  c.account.endRestore();
  await c.account.sync();
  expect(Object.keys(c.store.get().sessions)).toHaveLength(250);
  expect(cloud.users.ann.workouts['2026-12-02_B']).toBeTruthy();

  // Closed halfway: the next start finishes it.
  const d = await phone(cloud, 'ann');
  await d.account.login({ step: true });
  cloud.cutAfter(2);
  await d.account.restore();
  cloud.offline(false);
  const e = await phone(cloud, 'ann', d.storage);
  await e.account.sync();
  expect(Object.keys(e.store.get().sessions)).toHaveLength(250);
});

test('an account without a plan, or a phone that has it all already, logs in the plain way', async () => {
  const cloud = fakeCloud();
  const a = await phone(cloud, 'ann');
  expect(await a.account.login({ step: true })).toEqual({ ok: true, email: 'ann@test.invalid' });
  await a.store.putProfile({ unit: 'kg', plan: { kind: 'off' } });
  await a.store.putSession('2026-12-01_A', W(100, T0));
  await a.account.sync();
  await a.account.logout();
  expect((await a.account.login({ step: true })).back).toBeUndefined();
  expect(a.store.get().sessions['2026-12-01_A']).toBeTruthy();
});

test('an email and a code log in too; a wrong code does not', async () => {
  const cloud = fakeCloud();
  const a = await phone(cloud, 'x');
  expect(await a.account.sendCode('ann@test.invalid')).toEqual({ ok: true });
  expect(cloud.codes).toEqual(['ann@test.invalid']);
  expect((await a.account.login({ code: { email: 'ann@test.invalid', code: '000000' } })).error).toBe('code');
  expect(a.account.snapshot().user).toBeNull();
  expect((await a.account.login({ code: { email: 'ann@test.invalid', code: '123456' } })).ok).toBe(true);
  cloud.offline(true);
  expect(await a.account.sendCode('ann@test.invalid')).toEqual({ error: 'offline' });
});

test('another account on the same phone: data is set aside, never mixed', async () => {
  const cloud = fakeCloud();
  const p = await phone(cloud, 'ann');
  await p.store.putProfile({ unit: 'kg' });
  await p.store.putSession('s1', W(100, T0));
  await p.account.login();
  await p.account.sync();
  cloud.offline(true);
  await p.store.putSession('s2', W(120, T0 + 1)); // not backed up when Ann leaves
  await p.account.logout();
  expect(p.account.snapshot().user).toBeNull();
  cloud.offline(false);
  p.google.uid = 'bob';
  await p.account.login();
  await p.account.sync();
  expect(p.store.get().sessions).toEqual({});
  expect(cloud.users.bob.workouts).toEqual({});
  await p.account.logout();
  p.google.uid = 'ann';
  await p.account.login();
  await p.account.sync();
  expect(Object.keys(p.store.get().sessions).sort()).toEqual(['s1', 's2']);
  expect(Object.keys(cloud.users.ann.workouts).sort()).toEqual(['s1', 's2']);
});

test('delete all data and importing again both reach the backup', async () => {
  const cloud = fakeCloud();
  const p = await phone(cloud, 'ann');
  await p.account.login();
  await p.store.putProfile({ unit: 'kg', plan: { kind: 'off' } });
  await p.store.putSession('s1', W(100, T0));
  await p.account.sync();
  jest.setSystemTime(T0 + 9000);
  await p.store.replaceAll(wipedData(p.store.get(), Date.now()), { quiet: false });
  await p.account.sync();
  expect(p.store.get().sessions).toEqual({});
  expect(p.store.get().profile).toEqual({});
  expect(cloud.users.ann.workouts.s1.deleted).toBe(true);
  const back = undelete({ ...p.store.get(), sessions: { s1: W(100, T0) } }, ['s1']);
  await p.store.replaceAll(back, { quiet: false });
  await p.account.sync();
  await p.account.sync();
  expect(p.store.get().sessions.s1).toBeTruthy();
  expect(cloud.users.ann.workouts.s1.deleted).toBe(false);
});

test('delete account: the server first, then the phone; offline deletes nothing', async () => {
  const cloud = fakeCloud();
  const p = await phone(cloud, 'ann');
  await p.account.login();
  await p.store.putSession('s1', W(100, T0));
  await p.account.sync();
  cloud.offline(true);
  expect(await p.account.remove()).toEqual({ error: 'offline' });
  expect(p.store.get().sessions.s1).toBeTruthy();
  cloud.offline(false);
  expect(await p.account.remove()).toEqual({ ok: true });
  expect(cloud.users.ann).toBeUndefined();
  expect(p.store.get()).toMatchObject({ profile: null, sessions: {} });
  expect(p.account.snapshot().user).toBeNull();
});

test('the login lasts: old tokens renew, a restart stays logged in, a dead login keeps the data', async () => {
  const cloud = fakeCloud();
  const p = await phone(cloud, 'ann');
  await p.account.login();
  jest.setSystemTime(T0 + 2 * 3600e3);
  cloud.dropTokens();
  await p.store.putSession('s1', W(100, T0));
  expect((await p.account.sync()).ok).toBe(true);
  const again = await phone(cloud, 'ann', p.storage);
  expect(again.account.snapshot().user.email).toBe('ann@test.invalid');
  delete cloud.users.ann;
  jest.setSystemTime(T0 + 9 * 3600e3);
  await again.account.sync();
  expect(again.account.snapshot()).toMatchObject({ error: 'auth', user: { id: 'ann' } });
  expect(again.store.get().sessions.s1).toBeTruthy();
});

test('first login needs the backup to arrive: no internet halfway leaves you logged out', async () => {
  const cloud = fakeCloud();
  const p = await phone(cloud, 'ann');
  const select = cloud.api.select;
  cloud.api.select = async () => {
    cloud.offline(true);
    return select('x');
  };
  expect((await p.account.login()).error).toBe('offline');
  expect(p.account.snapshot().user).toBeNull();
});

test('api: what an answer means', async () => {
  const seen = [];
  const reply = (status, body) => createApi({ url: 'https://x.test', key: 'k', fetch: async (u, o) => (seen.push([u, o]), { ok: status < 300, status, text: async () => body }) });
  await reply(201, '').upsert('tok', 'kinbar_workouts', 'user_id,id', [{ id: 'a' }]);
  expect(seen[0][0]).toBe('https://x.test/rest/v1/kinbar_workouts?on_conflict=user_id,id');
  expect(seen[0][1].headers).toMatchObject({ apikey: 'k', Authorization: 'Bearer tok', Prefer: 'resolution=merge-duplicates,return=minimal' });
  await expect(reply(503, '{}').select('t', 'x', '')).rejects.toMatchObject({ kind: 'offline' });
  await expect(reply(200, '<html>').select('t', 'x', '')).rejects.toMatchObject({ kind: 'offline' });
  await expect(reply(401, '{"message":"JWT expired"}').select('t', 'x', '')).rejects.toMatchObject({ kind: 'auth' });
  await expect(reply(400, '{"msg":"used"}').refresh('r')).rejects.toMatchObject({ kind: 'auth' });
  await expect(reply(400, '{"msg":"provider is not enabled"}').signIn('t')).rejects.toMatchObject({ kind: 'other', status: 400 });
});
