import { render, screen, fireEvent, act } from '@testing-library/react-native';
import App from '../App';
import { createStore } from '../src/data';
import { createAccount } from '../src/account';
import { resetRestTimer } from '../src/workout/appRest';
import { backupLine } from '../src/screens/AccountCard';
import { fakeCloud, fakeGoogle, memStorage } from '../test-utils/cloud';

// Login, then the five setup screens, then the app; and the Account card in Settings.
const T0 = new Date(2026, 11, 21, 9, 0).getTime(); // Mon 21 Dec 2026, the design's sample day
beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  resetRestTimer(null);
  globalThis.__kinbarNoSetup = false;
  globalThis.__kinbarTest = false;
});
afterEach(() => {
  globalThis.__kinbarNoSetup = true;
  globalThis.__kinbarTest = true;
  globalThis.__kinbarMotion = false;
  jest.useRealTimers();
});
const press = (id) => fireEvent.press(screen.getByTestId(id));
const has = (id) => !!screen.queryByTestId(id);
const text = (id) => screen.getByTestId(id).props.children;
const type = (id, v) => fireEvent.changeText(screen.getByTestId(id), v);

async function openApp(cloud, uid = 'ann', storage = memStorage()) {
  const store = createStore({ storage, now: () => Date.now() });
  const google = fakeGoogle(uid);
  const account = createAccount({ store, storage, api: cloud.api, google, auto: false });
  const view = await render(<App store={store} account={account} />);
  await act(async () => {});
  return { store, account, google, storage, view };
}
async function setUp() {
  await press('setup-kind-meet');
  await press('setup-next');
  await type('setup-max-Squat', '182.5');
  await type('setup-max-Bench', '122.5');
  await type('setup-max-Deadlift', '215');
  expect(text('setup-total')).toBe('520 kg');
  await press('setup-next');
  await type('setup-bw', '92.4');
  await press('setup-next');
}

test('there is no way in without a login; errors say what to do; then setup, then Home', async () => {
  const cloud = fakeCloud();
  const p = await openApp(cloud);
  expect(has('login')).toBe(true);
  expect(has('screen-Home')).toBe(false);
  cloud.offline(true);
  await press('login-google');
  await act(async () => {});
  expect(text('login-error')).toBe('No internet. Connect once to log in, then Kinbar works offline.');
  cloud.offline(false);
  p.google.next = { cancelled: true };
  await press('login-google');
  await act(async () => {});
  expect(has('login-error')).toBe(false);
  p.google.next = null;
  await press('login-google');
  await act(async () => {});
  expect(text('setup-question')).toBe('What are you training for?');
  await setUp();
  expect(text('ahead-meta')).toBe('11 weeks to Sat, Mar 6');
  await press('setup-next');
  expect(text('setup-plan-meta')).toBe('11 weeks to Sat, Mar 6 · 4 days · ~75 min');
  expect(screen.getByText('Comp lifts: high bar · medium grip · conventional')).toBeTruthy();
  await press('plan-block-1');
  await press('setup-start');
  await act(async () => {});
  expect(has('onboarding')).toBe(false);
  expect(has('screen-Home')).toBe(true);
  expect(p.store.get().profile.plan).toMatchObject({ kind: 'meet', meet: '2027-03-06' });
  await act(async () => { await p.account.sync(); });
  expect(cloud.users.ann.profile.doc.maxes.Deadlift).toBe(215);
});

test('back keeps every answer, all the way to the goal', async () => {
  await openApp(fakeCloud());
  await press('login-google');
  await act(async () => {});
  await setUp();
  await press('setup-next');
  for (let i = 0; i < 2; i++) await press('setup-back');
  expect(screen.getByTestId('setup-bw').props.value).toBe('92.4');
  await press('setup-back');
  expect(screen.getByTestId('setup-max-Squat').props.value).toBe('182.5');
  await press('setup-back');
  expect(text('setup-meet-date')).toBe('Sat, Mar 6');
  expect(has('setup-back')).toBe(false); // the login is behind you
  await press('setup-kind-off');
  expect(text('setup-meet-date')).toBe('No meet date');
  expect(text('setup-weeks')).toBe('12 weeks');
});

test('someone with a plan only logs in: no setup, everything back', async () => {
  const cloud = fakeCloud();
  await openApp(cloud);
  await press('login-google');
  await act(async () => {});
  await setUp();
  await press('setup-next');
  await press('setup-start');
  await act(async () => {});
  const first = screen;
  await first.unmount();
  // The first phone never synced by timer here, so do it by hand on a second open.
  const q = await openApp(cloud);
  expect(has('login')).toBe(true);
  await q.store.putProfile({ unit: 'kg', plan: { kind: 'off', start: '2026-12-21' }, maxes: { Squat: 1, Bench: 1, Deadlift: 1 } });
  await press('login-google');
  await act(async () => {});
  expect(has('onboarding')).toBe(false);
  expect(has('screen-Home')).toBe(true);
});

test('with motion on, every step still lands where it should', async () => {
  globalThis.__kinbarMotion = true;
  await openApp(fakeCloud());
  const wait = (n) => act(async () => { await jest.advanceTimersByTimeAsync(n); });
  await press('login-google');
  await wait(50);
  expect(text('login-head')).toBe('You’re in');
  await wait(1300);
  expect(text('setup-question')).toBe('What are you training for?');
  await wait(700);
  expect(has('login')).toBe(false);
  await press('setup-kind-meet');
  await wait(600);
  await press('setup-next');
  await wait(600);
  await type('setup-max-Squat', '182.5');
  await type('setup-max-Bench', '122.5');
  await type('setup-max-Deadlift', '215');
  await wait(500);
  expect(text('setup-total')).toBe('520 kg');
  await press('setup-next');
  await wait(600);
  await press('setup-next');
  await wait(300);
  expect(+text('ahead-total')).toBeLessThan(540);
  await wait(1200);
  expect(+text('ahead-total')).toBeGreaterThan(530);
  await press('setup-next');
  await wait(800);
  expect(has('setup-start')).toBe(true);
});

describe('Settings > Account', () => {
  const inApp = async () => {
    const cloud = fakeCloud();
    const storage = memStorage();
    const store = createStore({ storage, now: () => Date.now() });
    await store.load();
    await store.putProfile({ unit: 'kg', plan: { kind: 'off', start: '2026-12-21' }, maxes: { Squat: 180, Bench: 120, Deadlift: 210 } });
    const p = await openApp(cloud, 'ann', storage);
    await press('login-google');
    await act(async () => { await p.account.sync(); });
    await press('tab-More');
    await press('more-settings');
    return { ...p, cloud };
  };
  test('shows the last backup; log out backs up first and warns when it can’t', async () => {
    const p = await inApp();
    expect(text('account-email')).toBe('ann@test.invalid');
    expect(text('account-backup')).toBe('Last backup just now');
    p.cloud.offline(true);
    await act(async () => { await p.store.putSession('s9', { date: '2026-12-21', ex: {}, updated: T0 }); });
    await press('logout');
    await act(async () => {});
    expect(has('logout-ask')).toBe(true);
    await press('logout-cancel');
    expect(p.account.snapshot().user).toBeTruthy();
    p.cloud.offline(false);
    await press('logout');
    await act(async () => {});
    expect(p.cloud.users.ann.workouts.s9).toBeTruthy();
    expect(has('login')).toBe(true);
    expect(p.store.get().sessions.s9).toBeTruthy(); // still on the phone
  });
  test('delete account asks first, then everything is gone and login shows', async () => {
    const p = await inApp();
    await press('delete-account');
    await press('delete-cancel');
    expect(p.cloud.users.ann).toBeTruthy();
    await press('delete-account');
    await press('delete-confirm');
    await act(async () => {});
    expect(p.cloud.users.ann).toBeUndefined();
    expect(p.store.get().profile).toBeNull();
    expect(has('login')).toBe(true);
  });
  test('the backup line', () => {
    const now = T0 + 5 * 6e4;
    expect(backupLine({ last: T0 }, 0, now)).toBe('Last backup 5 min ago');
    expect(backupLine({ last: T0, error: 'offline' }, 1, now)).toMatch(/No internet/);
    expect(backupLine({ last: 0, error: 'auth' }, 1, now)).toMatch(/^Log in again/);
  });
});

describe('while the number pad is up', () => {
  const { Keyboard } = require('react-native');
  let on;
  beforeEach(() => {
    on = {};
    jest.spyOn(Keyboard, 'addListener').mockImplementation((k, f) => {
      (on[k] = on[k] || new Set()).add(f);
      return { remove: () => on[k].delete(f) };
    });
  });
  afterEach(() => jest.restoreAllMocks());
  const pad = (up) => act(async () => { [`keyboardWill${up ? 'Show' : 'Hide'}`, `keyboardDid${up ? 'Show' : 'Hide'}`].forEach((k) => [...(on[k] || [])].forEach((f) => f({ endCoordinates: { height: 300, screenY: 500 } }))); });

  test('the graph folds away to one row on Your lifts and Days, and comes back', async () => {
    await openApp(fakeCloud());
    await press('login-google');
    await act(async () => {});
    await press('setup-kind-meet');
    await press('setup-next');
    expect(has('dock-slim')).toBe(false);
    await pad(true);
    expect(has('dock-slim')).toBe(true);
    await type('setup-max-Squat', '182.5');
    await type('setup-max-Bench', '122.5');
    await type('setup-max-Deadlift', '215');
    expect(screen.getByTestId('dock-slim')).toHaveTextContent('520 kgEst. total');
    await pad(false);
    expect(has('dock-slim')).toBe(false);
    expect(text('setup-total')).toBe('520 kg');
    await pad(true);
    await press('setup-next'); // Next closes the pad and brings the graph back
    expect(has('dock-slim')).toBe(false);
    await pad(true);
    expect(screen.getByTestId('dock-slim')).toHaveTextContent('4 days a weekAbout 75 min each');
    await press('setup-next');
    expect(has('dock-slim')).toBe(false);
    expect(text('ahead-meta')).toBe('11 weeks to Sat, Mar 6');
  });
});
