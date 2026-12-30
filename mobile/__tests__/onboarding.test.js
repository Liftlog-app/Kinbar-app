import { render, screen, fireEvent, act } from '@testing-library/react-native';
import App from '../App';
import { createStore } from '../src/data';
import { createAccount } from '../src/account';
import { resetRestTimer } from '../src/workout/appRest';
import { backupState, lastBackup } from '../src/more/logic';
import Storage from 'expo-sqlite/kv-store';
import { AGE_KEY } from '../src/onboard/age';
import { fakeCloud, fakeGoogle, memStorage } from '../test-utils/cloud';
import { liftText, setLift, setLifts, toPlan, typeWeight } from '../test-utils/onboard';

// Login, then the setup screens, then the app; and the Account card in Settings.
const T0 = new Date(2026, 11, 21, 9, 0).getTime(); // Mon 21 Dec 2026, the design's sample day
beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  resetRestTimer(null);
  globalThis.__kinbarNoSetup = false;
  globalThis.__kinbarTest = false;
  return Storage.setItem(AGE_KEY, '1'); // asked once on a phone; its own test starts without it
});
afterEach(() => {
  globalThis.__kinbarNoSetup = true;
  globalThis.__kinbarTest = true;
  globalThis.__kinbarMotion = false;
  globalThis.__kinbarTrial = false;
  globalThis.__kinbarEmail = false;
  jest.useRealTimers();
});
const press = (id) => fireEvent.press(screen.getByTestId(id));
const has = (id) => !!screen.queryByTestId(id);
const text = (id) => screen.getByTestId(id).props.children;
const flush = () => act(async () => { await jest.advanceTimersByTimeAsync(1); });
const MAX = { Squat: 182.5, Bench: 122.5, Deadlift: 215 };

async function openApp(cloud, uid = 'ann', storage = memStorage()) {
  const store = createStore({ storage, now: () => Date.now() });
  const google = fakeGoogle(uid);
  const account = createAccount({ store, storage, api: cloud.api, google, auto: false });
  const view = await render(<App store={store} account={account} />);
  await act(async () => {});
  return { store, account, google, storage, view };
}

test('there is no way in without a login; errors say what to do; then setup, then Home', async () => {
  const cloud = fakeCloud();
  const p = await openApp(cloud);
  expect(has('login')).toBe(true);
  expect(has('screen-Home')).toBe(false);
  expect(text('login-sub')).toBe('Powerlifting plans that adjust to every set you log. Free for 14 days, then a subscription.');
  expect(has('login-email')).toBe(false); // codes can't be sent yet
  cloud.offline(true);
  await press('login-google');
  await flush();
  expect(text('login-error')).toBe('No internet. Connect once to log in, then Kinbar works offline.');
  cloud.offline(false);
  p.google.next = { cancelled: true };
  await press('login-google');
  await flush();
  expect(has('login-error')).toBe(false);
  p.google.next = null;
  await press('login-google');
  await flush();
  expect(text('setup-question')).toBe('What are you training for?');
  expect(text('setup-toast')).toBe('New account: ann@test.invalid');
  await toPlan({ maxes: MAX, bw: 92.4 });
  expect(text('setup-plan-name')).toBe('11 weeks to meet day');
  expect(text('setup-plan-meta')).toBe('Sat, Mar 6 · 4 days a week · ~75 min');
  await press('plan-climb');
  expect(has('setup-blocks')).toBe(true);
  await press('setup-start');
  await flush();
  expect(has('onboarding')).toBe(false);
  expect(has('screen-Home')).toBe(true);
  expect(p.store.get().profile).toMatchObject({ plan: { kind: 'meet', meet: '2027-03-06' }, maxes: MAX, bw: 92.4, unit: 'kg' });
  await act(async () => { await p.account.sync(); });
  expect(cloud.users.ann.profile.doc.maxes.Deadlift).toBe(215);
});

test('18 and over is asked once on a phone, before Google; Go back starts nothing', async () => {
  await Storage.removeItem(AGE_KEY);
  const p = await openApp(fakeCloud());
  const signIn = jest.spyOn(p.google, 'signIn');
  await press('login-google');
  await flush();
  expect(screen.getByText('Terms and Conditions')).toBeTruthy();
  await press('age-no');
  expect(has('age-sheet')).toBe(false);
  expect(signIn).not.toHaveBeenCalled();
  await press('login-google');
  await flush();
  await press('age-ok');
  await flush();
  expect(signIn).toHaveBeenCalledTimes(1);
  expect(text('setup-question')).toBe('What are you training for?');
  expect(await Storage.getItem(AGE_KEY)).toBe('1');
});

test('the wrong account: Switch goes back to the login', async () => {
  const p = await openApp(fakeCloud());
  await press('login-google');
  await flush();
  await press('setup-toast-action');
  await flush();
  expect(has('login')).toBe(true);
  expect(p.account.snapshot().user).toBeNull();
  p.google.uid = 'bob';
  await press('login-google');
  await flush();
  expect(text('setup-toast')).toBe('New account: bob@test.invalid');
});

test('an email and its code log in, once that is switched on', async () => {
  globalThis.__kinbarEmail = true;
  const cloud = fakeCloud();
  await openApp(cloud);
  await press('login-email');
  await flush();
  await press('email-send');
  expect(text('email-error')).toBe('Type your email first.');
  await fireEvent.changeText(screen.getByTestId('email-in'), 'ann@test');
  await press('email-send');
  expect(text('email-error')).toBe('That email looks incomplete. Check for a typo.');
  await fireEvent.changeText(screen.getByTestId('email-in'), 'ann@test.invalid');
  await press('email-send');
  await flush();
  expect(cloud.codes).toEqual(['ann@test.invalid']);
  await fireEvent.changeText(screen.getByTestId('code-in'), '000000');
  await flush();
  expect(text('code-error')).toBe('That code doesn’t match. Check it or send a new one.');
  await fireEvent.changeText(screen.getByTestId('code-in'), '123456');
  await flush();
  expect(text('setup-question')).toBe('What are you training for?');
});

test('back keeps every answer, all the way to the goal', async () => {
  await openApp(fakeCloud());
  await press('login-google');
  await flush();
  await toPlan({ maxes: MAX, bw: 92.4 });
  await press('setup-back');
  expect(has('made-number')).toBe(true);
  await press('setup-back');
  expect(text('setup-bw-value')).toBe('92.4');
  for (let i = 0; i < 3; i++) await press('setup-back'); // days, style, lifts
  expect(text('setup-question')).toBe('Your best deadlift');
  expect(['Squat', 'Bench', 'Deadlift'].map(liftText)).toEqual(['182.5', '122.5', '215']);
  await press('setup-back');
  await press('setup-back');
  expect(text('setup-question')).toBe('Your best squat');
  await press('setup-back');
  expect(text('setup-question')).toBe('Which units do you use?');
  await press('setup-back');
  expect(text('setup-meet-date')).toBe('Sat, Mar 6');
  await press('setup-back');
  expect(screen.getByTestId('setup-kind-meet').props.accessibilityState.checked).toBe(true);
  expect(has('setup-back')).toBe(false); // nothing behind it: the login is done
  await press('setup-kind-off');
  await press('setup-next');
  expect(text('setup-question')).toBe('Which units do you use?'); // no date to ask
});

test('changing the unit converts what is already there', async () => {
  await openApp(fakeCloud());
  await press('login-google');
  await flush();
  await press('setup-kind-off');
  await press('setup-next');
  await press('setup-next');
  await setLifts({ Squat: 180, Bench: 120, Deadlift: 200 });
  expect(text('setup-total')).toBe('500 kg');
  for (let i = 0; i < 3; i++) await press('setup-back');
  await press('setup-unit-lb');
  await press('setup-next');
  expect(['Squat', 'Bench', 'Deadlift'].map(liftText)).toEqual(['397', '264.5', '441']);
  await setLift('Squat', 400);
  await press('setup-back');
  await press('setup-unit-kg');
  await press('setup-next');
  expect(['Squat', 'Bench', 'Deadlift'].map(liftText)).toEqual(['181.5', '120', '200']);
});

test('your own program: name, days, lifts, targets, undo, a meet date; then units, lifts, bodyweight and in', async () => {
  const p = await openApp(fakeCloud());
  await press('login-google');
  await flush();
  await press('setup-own');
  await fireEvent.changeText(screen.getByTestId('own-name'), 'Winter block');
  expect(text('own-sum')).toBe('4 weeks, 3 days a week');
  await press('own-week-more');
  expect(text('own-sum')).toBe('5 weeks, 3 days a week');
  // A new day opens the lift list by itself.
  await press('own-add-day');
  expect(has('lift-library')).toBe(true);
  await press('lib-close');
  await press('own-add-lifts');
  await press('lib-Romanian deadlift');
  await press('lib-Lat pulldown');
  await press('lib-add');
  expect(text('own-line-Lat pulldown')).toBe('3 × 8–12 at RPE 8');
  await press('own-open-Romanian deadlift');
  const turn = (id, d) => fireEvent(screen.getByTestId(id), 'accessibilityAction', { nativeEvent: { actionName: d } });
  await turn('wheel-sets', 'decrement');
  await turn('wheel-target', 'increment');
  expect(text('own-line-Romanian deadlift')).toBe('3 × 5 at 72.5%');
  await press('own-tgt-rpe');
  expect(text('own-line-Romanian deadlift')).toBe('3 × 5 at RPE 6');
  await press('own-remove');
  expect(has('own-lift-Romanian deadlift')).toBe(false);
  await press('setup-toast-action'); // Undo
  expect(has('own-lift-Romanian deadlift')).toBe(true);
  await press('own-open-Lat pulldown');
  await press('own-swap');
  await press('lib-Pull-up (weighted)');
  expect(has('own-lift-Pull-up (weighted)')).toBe(true);
  await press('setup-next'); // Done
  // A block of its own, still empty: Next says which day needs a lift.
  await press('own-add-block');
  await press('own-empty');
  await press('setup-next');
  expect(text('setup-toast')).toBe('Add a lift to day 1 first');
  await press('own-remove-block');
  await press('own-meet');
  expect(has('setup-meet-date')).toBe(false); // nothing picked for you
  await press('setup-next');
  expect(text('setup-toast')).toBe('Pick your meet date first');
  await press('setup-day-2027-03-13');
  await press('setup-next');
  expect(text('own-meet-date')).toBe('Sat, Mar 13');
  await press('setup-next');
  expect(text('setup-question')).toBe('Which units do you use?');
  await press('setup-next');
  await setLifts(MAX);
  await press('setup-next');
  expect(text('setup-question')).toBe('What do you weigh?'); // no style or days: the program says them
  await press('setup-next');
  await flush();
  expect(has('onboarding')).toBe(false);
  const pr = p.store.get().profile;
  expect(pr.plan.kind).toBe('own');
  expect(pr.program).toMatchObject({ own: true, name: 'Winter block', meet: '2027-03-13' });
  expect(pr.program.blocks[0].weeks).toBe(5);
  expect(Object.values(pr.program.blocks[0].days)[3].map((e) => e.n)).toEqual(['Romanian deadlift', 'Pull-up (weighted)']);
});

describe('someone with a plan', () => {
  const past = async (n) => {
    const cloud = fakeCloud();
    const a = await openApp(cloud);
    await press('login-google');
    await flush();
    await a.store.putProfile({ unit: 'kg', plan: { kind: 'off', start: '2026-12-21' }, maxes: { Squat: 180, Bench: 120, Deadlift: 210 } });
    for (let i = 0; i < n; i++) {
      const date = new Date(Date.parse('2026-08-01') + i * 864e5).toISOString().slice(0, 10);
      await a.store.putSession(`${date}_A`, { date, s: 'A', ex: { Squat: [{ w: 100, r: 5 }] }, updated: T0 - 1000 });
    }
    await act(async () => { await a.account.sync(); });
    await screen.unmount();
    return cloud;
  };
  test('on a new phone: no questions, the workouts come in, then Home', async () => {
    const cloud = await past(120);
    const b = await openApp(cloud);
    await press('login-google');
    await flush();
    expect(screen.getByText('Welcome back')).toBeTruthy();
    expect(screen.getByTestId('back-number')).toHaveTextContent('120 sessions');
    expect(text('back-sub')).toBe('All back on this phone');
    expect(screen.getByText('Aug 2026')).toBeTruthy();
    await press('back-go');
    expect(has('onboarding')).toBe(false);
    expect(has('screen-Home')).toBe(true);
    expect(Object.keys(b.store.get().sessions)).toHaveLength(120);
  });
  test('the connection drops halfway: try again, or train now and get the rest later', async () => {
    const cloud = await past(120);
    const b = await openApp(cloud);
    cloud.cutAfter(2);
    await press('login-google');
    await flush();
    expect(text('back-sub')).toBe('Connection lost. 20 still to come.');
    await press('back-go');
    await flush();
    expect(text('back-sub')).toBe('Connection lost. 20 still to come.'); // still offline
    cloud.offline(false);
    await press('back-skip');
    expect(has('screen-Home')).toBe(true);
    await act(async () => { await b.account.sync(); });
    expect(Object.keys(b.store.get().sessions)).toHaveLength(120);
  });
  test('nothing logged yet: straight to Home', async () => {
    const cloud = await past(0);
    await openApp(cloud);
    await press('login-google');
    await flush();
    expect(has('onboarding')).toBe(false);
    expect(has('screen-Home')).toBe(true);
  });
});

test('the trial stays out of the way until it is switched on, and never starts without Google Play', async () => {
  globalThis.__kinbarTrial = true;
  await openApp(fakeCloud());
  await press('login-google');
  await flush();
  await toPlan({ maxes: MAX });
  await press('setup-start');
  expect(text('trial-plan')).toBe('Your meet plan');
  expect(text('trial-length')).toBe('11 weeks to Sat, Mar 6');
  expect(text('fine')).toBe('$0 today. Then $79.99 a year, renews until you cancel in Google Play.');
  await press('bill-month');
  expect(text('fine')).toMatch(/\$14\.99 a month/);
  await press('trial-start');
  await flush();
  expect(has('step-trial')).toBe(true);
  expect(has('step-remind')).toBe(false);
  await press('trial-close');
  expect(has('setup-start')).toBe(true);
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
  await press('setup-kind-off');
  await press('setup-next');
  await wait(600);
  expect(text('setup-question')).toBe('Which units do you use?');
  await press('setup-next');
  await wait(2600);
  for (const k of ['Squat', 'Bench', 'Deadlift']) {
    expect(text('setup-question')).toBe(`Your best ${k.toLowerCase()}`);
    await press('setup-more');
    await wait(400);
    await press('setup-next');
    await wait(1800);
  }
  expect(text('setup-question')).toBe('How do you lift?');
  for (let i = 0; i < 3; i++) {
    await press('setup-next');
    await wait(600);
  }
  expect(has('made-number')).toBe(true);
  await wait(5000);
  await press('setup-next');
  await wait(800);
  expect(has('setup-start')).toBe(true);
  expect(has('made-number')).toBe(false);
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
    await press('settings-account');
    return { ...p, cloud };
  };
  test('shows the last backup; log out backs up first and warns when it can’t', async () => {
    const p = await inApp();
    expect(text('account-email')).toBe('ann@test.invalid');
    expect(text('account-backup')).toBe('Backed up');
    await press('account-when');
    expect(text('account-backup')).toBe('Last backup just now');
    p.cloud.offline(true);
    await act(async () => { await p.store.putSession('s9', { date: '2026-12-21', ex: {}, updated: T0 }); });
    await press('logout');
    await act(async () => {});
    expect(has('logout-ask')).toBe(true);
    await press('sheet-close');
    await act(async () => { await jest.advanceTimersByTimeAsync(600); });
    expect(has('logout-ask')).toBe(false);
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
    await press('sheet-close');
    await act(async () => { await jest.advanceTimersByTimeAsync(600); });
    expect(has('delete-ask')).toBe(false);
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
    expect(lastBackup({ last: T0 }, now)).toBe('Last backup 5 min ago');
    expect(backupState({ last: T0 }, 0)).toEqual({ text: 'Backed up', ok: true });
    expect(backupState({ last: T0 }, 1).text).toBe('Backing up…');
    expect(backupState({ last: T0, error: 'offline' }, 1)).toEqual({ text: 'Offline. Backs up when you’re back.' });
    expect(backupState({ last: 0, error: 'auth' }, 1)).toEqual({ text: 'Backup paused' });
  });
});
