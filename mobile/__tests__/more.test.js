// More (redesign 2026-12-29): the page, Meets, Settings, Account, Import and export. Going in and
// out of every page, each pop-up, Undo, leaving halfway, lb, and no account.
import { BackHandler } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import App from '../App';
import { createAccount } from '../src/account';
import { createStore, STORAGE_KEY } from '../src/data';
import { createCoach } from '../src/coach';
import { backupState, meetsModel, moreModel, nextMeet } from '../src/more/logic';
import { guesses } from '../src/program/liftLibrary';
import { toProgram, weekDraft } from '../src/program/own';
import { imported, planImport, readFile, withImport, withoutImport } from '../src/transfer/model';
import { defaults, setupPatch } from '../src/setup/model';
import { resetRestTimer } from '../src/workout/appRest';
import { fakeCloud, fakeGoogle } from '../test-utils/cloud';
import { isOver } from '../test-utils/layers';
import * as files from '../src/transfer/files';

jest.mock('../src/transfer/files', () => ({ pickText: jest.fn(), shareText: jest.fn(async () => true) }));

const TODAY = '2026-12-21'; // a Monday
const T0 = new Date(TODAY + 'T09:41').getTime();
const coachWith = (data = { profile: null, sessions: {} }) => createCoach({ now: () => Date.now(), data, view: { date: TODAY, k: null } });
function memStorage(initial = {}) {
  const mem = new Map(Object.entries(initial));
  return { mem, getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v), removeItem: async (k) => void mem.delete(k) };
}
const at = (w, good = true) => ({ w, good });
const meetOn = (date, name, s, b, d, unit = 'kg') => ({ date, name, unit, bw: 93, total: s + b + d, dots: 380, gl: 78, was: {}, lifts: { Squat: [at(s - 10), at(s - 5), at(s)], Bench: [at(b - 5), at(b - 2.5), at(b)], Deadlift: [at(d - 10), at(d - 5), at(d)] } });
const MEETS = [meetOn('2026-10-03', 'Fall Open', 217.5, 145, 257.5), meetOn('2026-04-18', 'Spring Classic', 207.5, 137.5, 247.5), meetOn('2025-06-28', 'Summer Open', 187.5, 125, 225)];
const planned = (extra = {}, meet = '2027-04-10') => ({ ...setupPatch(coachWith(), { ...defaults(coachWith(), TODAY), kind: 'meet', meet, unit: 'kg', bw: '93', maxes: { Squat: '215', Bench: '142.5', Deadlift: '257.5' } }, TODAY), meets: MEETS, ...extra });
const DAY = { '2026-12-18_x': { date: '2026-12-18', s: 'A', dn: 'Squat', updated: T0 - 3 * 864e5, dur: 50, ex: { Squat: [{ w: 190, r: 3, e: 8 }] } } };

const press = (id) => fireEvent.press(screen.getByTestId(id));
const has = (id) => !!screen.queryByTestId(id);
const text = (id) => [].concat(screen.getByTestId(id).props.children).join('');
const wait = (ms = 700) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });
// What a tap on it runs, to tap twice in one moment.
const tapOf = (id) => {
  const { props } = screen.getByTestId(id);
  const e = { persist() {}, stopPropagation() {}, preventDefault() {}, nativeEvent: {} };
  return () => props.onClick(e);
};
let backs;
const hardware = async () => { await act(async () => { [...backs].reverse().some((f) => f()); }); await wait(); };

async function openMore(profile = planned(), sessions = DAY, { cloud } = {}) {
  const storage = memStorage(profile ? { [STORAGE_KEY]: JSON.stringify({ profile, sessions, del: {} }) } : {});
  const store = createStore({ storage, now: () => Date.now() });
  let account = null;
  if (cloud) {
    await store.load();
    account = createAccount({ store, storage, api: cloud.api, google: fakeGoogle('ann'), auto: false });
  }
  await render(<App store={store} account={account} />);
  if (cloud) {
    await act(async () => {});
    await press('login-google');
    await act(async () => {});
    if (has('age-ok')) { await press('age-ok'); await wait(); }
    await act(async () => { await account.sync(); });
  }
  await screen.findByTestId('screen-Home');
  if (has('ask-dim')) await press('ask-dim');
  await press('tab-More');
  await wait();
  return { store, account };
}

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  resetRestTimer(null);
  globalThis.__kinbarTest = false;
  files.pickText.mockReset();
  files.shareText.mockClear();
  backs = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, f) => { backs.push(f); return { remove: () => { backs = backs.filter((x) => x !== f); } }; });
});
afterEach(() => {
  globalThis.__kinbarTest = true;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('what the pages say', () => {
  test('More counts the workouts and meets in History, not the one still going', () => {
    const data = { profile: planned(), sessions: { ...DAY, live: { date: TODAY, s: 'A', live: true, start: T0, ex: { Squat: [{ w: 100, r: 5 }] } } } };
    const m = moreModel(coachWith(data), data);
    expect(m.meets).toBe(3);
    expect(m.history).toBe(4);
  });
  test('meets: newest first, a gain only over every meet before it, the year when it isn’t this one', () => {
    const low = { profile: planned({ meets: [meetOn('2026-11-07', 'Bad Day', 180, 120, 220), ...MEETS] }), sessions: {} };
    const rows = meetsModel(coachWith(low), low, TODAY);
    expect(rows.map((r) => [r.name, r.day, r.total, r.up])).toEqual([['Bad Day', 'Nov 7', 520, 0], ['Fall Open', 'Oct 3', 620, 27.5], ['Spring Classic', 'Apr 18', 592.5, 55], ['Summer Open', 'Jun 28, 2025', 537.5, 0]]);
  });
  test('the next meet, from far away to after it, and where a tap goes', () => {
    const on = (meet) => nextMeet(coachWith({ profile: { ...planned(), plan: { ...planned().plan, meet } }, sessions: {} }), TODAY);
    expect(on('2027-04-10')).toMatchObject({ when: '16 weeks', day: 'Sat, Apr 10', to: 'plan' });
    expect(on('2027-01-02')).toMatchObject({ when: '12 days', to: 'plan' });
    expect(on('2026-12-26')).toMatchObject({ when: '5 days', to: 'attempts' });
    expect(on('2026-12-22')).toMatchObject({ when: 'Tomorrow', to: 'attempts' });
    expect(on(TODAY)).toMatchObject({ when: 'Today', to: 'attempts' });
    expect(on('2026-12-19')).toMatchObject({ when: 'Log your results', to: 'results' });
    const off = setupPatch(coachWith(), { ...defaults(coachWith(), TODAY), kind: 'off', unit: 'kg', maxes: { Squat: '215', Bench: '142.5', Deadlift: '257.5' } }, TODAY);
    expect(nextMeet(coachWith({ profile: off, sessions: {} }), TODAY)).toEqual({ date: '', to: 'move' });
    expect(nextMeet(coachWith({ profile: { unit: 'kg' }, sessions: {} }), TODAY)).toEqual({ date: '', to: 'programs' });
  });
  test('a failed backup says so, whatever was backed up before', () => {
    expect(backupState({ last: T0, error: 'server' }, 0).text).toBe('Backup didn’t work. Trying again soon.');
    expect(backupState({ last: 0 }, 0)).toEqual({ text: 'Not backed up yet' });
  });
  test('names from a file: the closest lifts come first, nonsense gets none', () => {
    expect(guesses('Incline DB press 30°')[0]).toBe('Incline dumbbell press');
    expect(guesses('Machine crunch (cable)')[0]).toBe('Cable crunch');
    expect(guesses('Bulgarian DB split squats')[0]).toBe('Bulgarian split squat');
    expect(guesses('Foo')).toBeNull();
  });
});

describe('More and Meets', () => {
  test('nothing yet: both cards say so, and Meets has an empty page', async () => {
    await openMore({ ...planned(), meets: [] }, {});
    expect(text('more-History-detail')).toBe('No workouts yet');
    expect(text('more-meets-detail')).toBe('No results yet');
    await press('more-meets');
    expect(text('meets-when')).toBe('16 weeks');
    expect(has('meets-empty')).toBe(true);
  });
  test('Back, Android’s Back and a tap on the tab all lead to More', async () => {
    await openMore();
    await press('more-settings');
    await wait();
    await press('settings-account');
    await wait();
    expect(isOver(screen.root, 'account-page', 'settings-page')).toBe(true);
    await hardware();
    expect([has('account-page'), has('settings-page')]).toEqual([false, true]);
    await hardware();
    expect(has('settings-page')).toBe(false);
    await press('more-settings');
    await press('settings-account');
    await wait();
    await press('tab-More');
    await wait();
    expect([has('account-page'), has('settings-page'), has('more-page')]).toEqual([false, false, true]);
  });
  test('the next meet opens the plan over Meets; Back returns there; a double tap opens it once', async () => {
    await openMore();
    await press('more-meets');
    await wait();
    await press('meets-next');
    await wait();
    expect(screen.getAllByTestId('plan-screen')).toHaveLength(1);
    expect(isOver(screen.root, 'plan-screen', 'meets-page')).toBe(true);
    expect(screen.getByTestId('plan-back').props.accessibilityLabel).toMatch(/Meets/);
    await press('plan-back');
    await wait();
    expect([has('plan-screen'), has('meets-page')]).toEqual([false, true]);
    await press('meets-next');
    await wait();
    await hardware();
    expect([has('plan-screen'), has('meets-page')]).toEqual([false, true]);
  });
  test('a meet of your own program shows as the next one', async () => {
    const p = toProgram({ ...weekDraft(3), meet: '2027-02-20' });
    const profile = { unit: 'kg', maxes: { Squat: 200, Bench: 140, Deadlift: 240 }, program: p, plan: { kind: 'own', start: TODAY }, meets: MEETS };
    expect(nextMeet(coachWith({ profile, sessions: {} }), TODAY)).toMatchObject({ when: '9 weeks', to: 'plan' });
  });
  test('delete a meet from Meets: back on the list with Undo, which puts everything back', async () => {
    const { store } = await openMore();
    const before = JSON.stringify(store.get().profile);
    await press('more-meets');
    await wait();
    expect(screen.getByTestId('meet-0-up').props.children).toBe('+27.5 kg');
    await press('meet-1');
    await wait();
    expect(has('hist-workout')).toBe(true);
    await press('hist-menu');
    await press('hist-delete');
    await wait(1500);
    expect(has('meets-page')).toBe(true);
    expect(store.get().profile.meets.map((m) => m.name)).toEqual(['Fall Open', 'Summer Open']);
    expect([has('meet-1'), has('meet-2')]).toEqual([true, false]);
    expect(screen.getByTestId('meet-0-up').props.children).toBe('+82.5 kg');
    await press('toast-action');
    await wait();
    expect(has('meet-2')).toBe(true);
    expect(JSON.parse(JSON.stringify(store.get().profile)).meets).toEqual(JSON.parse(before).meets);
    expect(store.get().profile.maxes).toEqual(JSON.parse(before).maxes);
  });
  test('Undo while the row is still closing: it stands there again', async () => {
    await openMore();
    await press('more-meets');
    await wait();
    await press('meet-1');
    await wait();
    await press('hist-menu');
    await press('hist-delete');
    await screen.findByTestId('toast-action');
    await press('toast-action');
    await wait();
    expect(has('meet-2')).toBe(true);
    expect(isShown('meet-1-total')).toBe(true);
  });
});
// Not folded away by any View around it.
function isShown(id) {
  const { StyleSheet } = require('react-native');
  for (let e = screen.getByTestId(id); e; e = e.parent) {
    const s = StyleSheet.flatten(e.props.style) || {};
    if (s.height === 0 || s.opacity === 0) return false;
  }
  return true;
}

describe('Settings', () => {
  const open = async (...a) => {
    const x = await openMore(...a);
    await press('more-settings');
    await wait();
    return x;
  };
  test('units to lb and back: everything changes with it, the bodyweight shows one decimal and comes back the same', async () => {
    const { store } = await open();
    await press('units-lb');
    expect(screen.getByTestId('set-bw').props.value).toBe('205');
    expect(text('set-bar-value')).toMatch(/45 lb/);
    await press('set-bar');
    expect([has('set-bar-35'), has('set-bar-20')]).toEqual([true, false]);
    await press('set-bar-35');
    expect(store.get().profile.gear.lb.bar).toBe(35);
    await press('units-kg');
    expect(screen.getByTestId('set-bw').props.value).toBe('93');
    expect(text('set-bar-value')).toMatch(/20 kg/);
    expect(store.get().profile.maxes.Squat).toBe(215);
  });
  test('a bodyweight half typed is kept when you leave; nonsense is not', async () => {
    const { store } = await open();
    await fireEvent.changeText(screen.getByTestId('set-bw'), '91,5');
    await press('settings-back');
    await wait();
    expect(store.get().profile.bw).toBe(91.5);
    await press('more-settings');
    await fireEvent.changeText(screen.getByTestId('set-bw'), '3');
    await fireEvent(screen.getByTestId('set-bw'), 'blur');
    expect(store.get().profile.bw).toBe(91.5);
    expect(screen.getByTestId('set-bw').props.value).toBe('91.5');
  });
  test('one list is open at a time; the rest timer saves each choice', async () => {
    const { store } = await open();
    await press('set-main');
    expect(has('set-main-300')).toBe(true);
    await press('set-rest');
    await wait();
    expect([has('set-rest-60'), screen.getByTestId('set-main').props.accessibilityState.expanded]).toEqual([true, false]);
    await press('set-rest-60');
    await press('set-rest-auto');
    await press('set-rest-adapt');
    expect(store.get().profile.timer).toMatchObject({ auto: false, adapt: false });
    expect(text('set-rest-value')).toBe('1:00');
  });
});

describe('Account', () => {
  const open = async (cloud = fakeCloud()) => {
    const x = await openMore(planned(), DAY, { cloud });
    await press('more-settings');
    await press('settings-account');
    await wait();
    return { ...x, cloud };
  };
  test('without an account only Delete all data shows', async () => {
    await openMore();
    await press('more-settings');
    await press('settings-account');
    expect([has('wipe'), has('logout'), has('delete-account'), has('account-card')]).toEqual([true, false, false, false]);
  });
  test('log out while offline: it warns, and logs out anyway when you say so; the workouts stay on the phone', async () => {
    const p = await open();
    p.cloud.offline(true);
    await act(async () => { await p.store.putProfile({ bw: 94 }); });
    await press('logout');
    await wait();
    expect(has('logout-ask')).toBe(true);
    expect(text('account-backup')).toMatch(/^Offline/);
    await press('logout-confirm');
    await wait();
    expect(has('login')).toBe(true);
    expect(Object.keys(p.store.get().sessions)).toHaveLength(1);
  });
  test('delete account while offline: nothing is deleted and the pop-up says why', async () => {
    const p = await open();
    p.cloud.offline(true);
    await press('delete-account');
    await press('delete-confirm');
    await wait();
    expect(screen.getByText('No internet. Nothing was deleted. Connect and try again.')).toBeTruthy();
    expect(p.cloud.users.ann).toBeTruthy();
    expect(p.store.get().profile).toBeTruthy();
  });
  test('delete all data also empties the backup', async () => {
    const p = await open();
    expect(Object.keys(p.cloud.users.ann.workouts)).toHaveLength(1);
    await press('wipe');
    await press('wipe-confirm');
    await wait();
    await act(async () => { await p.account.sync(); });
    expect(p.store.get().sessions).toEqual({});
    expect(Object.values(p.cloud.users.ann.workouts).filter((w) => !w.deleted)).toHaveLength(0);
  });
});

const row = (d, title, lift, w, r) => `${d} 17:30:00,${title},1h 5m,${lift},1,${w},${r},0,0,,,8`;
const csv = (rows, head = 'Weight (kg)') => [`Date,Workout Name,Duration,Exercise Name,Set Order,${head},Reps,Distance,Seconds,Notes,Workout Notes,RPE`, ...rows].join('\n');
const ROWS = [row('2026-11-30', 'Squat day', 'Squat (Barbell)', 215, 3), row('2026-12-02', 'Bench day', 'Bench Press (Barbell)', 135, 3), row('2026-12-04', 'Odd day', 'Incline DB press 30°', 30, 10)];
const STRONG = { name: 'strong.csv', text: csv(ROWS) };

describe('Import and export', () => {
  const open = async (...a) => {
    const x = await openMore(...a);
    await press('more-settings');
    await press('settings-impx');
    await wait();
    return x;
  };
  const choose = async (f, from = 'strong') => {
    files.pickText.mockResolvedValueOnce(f);
    await press(`impx-${from}`);
    await press('impx-choose');
    await wait();
  };
  test('no file picked: the pop-up stays; a wrong one says so and offers another', async () => {
    await open();
    await choose(null, 'hevy');
    expect([has('impx-choose'), has('impx-file-err')]).toEqual([true, false]);
    files.pickText.mockResolvedValueOnce({ error: 'That file is too big to be a workout export.' });
    await press('impx-choose');
    await wait();
    expect(screen.getByText('That file is too big to be a workout export.')).toBeTruthy();
    await press('sheet-close');
    await wait();
    expect([has('impx-choose'), has('import-page'), has('import-export')]).toEqual([false, false, true]);
  });
  test('look at a file and leave: nothing is saved', async () => {
    const { store } = await open();
    await choose(STRONG);
    expect(screen.getByTestId('impx-count').props.accessibilityLabel).toBe('3');
    expect(text('impx-span')).toBe('Nov 30 to Dec 4');
    await hardware();
    expect(has('import-page')).toBe(false);
    expect(Object.keys(store.get().sessions)).toHaveLength(1);
  });
  test('match a lift, take it back, match again, import: saved under the matched name; Undo removes it all', async () => {
    const { store } = await open();
    await choose(STRONG);
    const raw = 'Incline DB press 30°';
    await press(`impx-match-${raw}`);
    await fireEvent.press(screen.getByText('Incline dumbbell press'));
    await wait();
    expect(text(`impx-fix-${raw}`)).toBe('Incline dumbbell press');
    await press('toast-action');
    expect(has(`impx-fix-${raw}`)).toBe(false);
    await press(`impx-match-${raw}`);
    await fireEvent.press(screen.getByText('Incline dumbbell press'));
    await wait();
    await act(async () => { const go = tapOf('impx-go'); go(); go(); }); // a double tap
    await wait();
    expect(has('import-page')).toBe(false);
    expect(Object.keys(store.get().sessions)).toHaveLength(4);
    const odd = Object.values(store.get().sessions).find((d) => d.dn === 'Odd day');
    expect(Object.keys(odd.ex)).not.toContain(raw);
    expect(store.get().profile.maxes.Squat).toBe(215); // importing alone changes no max
    await press('toast-action');
    await wait();
    expect(Object.keys(store.get().sessions)).toEqual(Object.keys(DAY));
    expect(has('impx-last-row')).toBe(false);
    expect(store.get().profile.lastImport).toBeUndefined();
  });
  test('the same file twice: it is all here already, and another can be picked', async () => {
    await open();
    await choose(STRONG);
    await press('impx-go');
    await wait();
    await choose(STRONG);
    expect(has('impx-all-here')).toBe(true);
    files.pickText.mockResolvedValueOnce({ name: 'more.csv', text: csv([...ROWS, row('2026-12-07', 'New day', 'Squat (Barbell)', 200, 3)]) });
    await press('impx-again');
    await wait();
    expect(screen.getByTestId('impx-count').props.accessibilityLabel).toBe('1');
    expect(text('impx-span')).toBe('Dec 7. 3 already in Kinbar');
  });
  test('a file that doesn’t say kg or lb asks, and the maxes follow the answer', async () => {
    const { store } = await open();
    await choose({ name: 'old.csv', text: csv(ROWS, 'Weight') });
    const kg = parseFloat(text('impx-found-Squat-v'));
    await press('impx-unit-lb');
    const lb = parseFloat(text('impx-found-Squat-v'));
    expect(lb / kg).toBeCloseTo(0.4536, 1);
    await press('impx-go');
    await wait();
    const s = Object.values(store.get().sessions).find((d) => d.dn === 'Squat day');
    expect(s.ex.Squat[0].w).toBeCloseTo(97.5, 0);
  });
  test('Use these maxes changes them once and can be undone; removing the import asks first and has Undo', async () => {
    const { store } = await open();
    await choose(STRONG);
    await press('impx-go');
    await wait();
    expect(has('impx-max-Squat')).toBe(true);
    await press('impx-use');
    await wait();
    expect(store.get().profile.maxes.Squat).toBeGreaterThan(215);
    await press('toast-action');
    expect(store.get().profile.maxes.Squat).toBe(215);
    await press('impx-last-row');
    await press('impx-undo');
    await press('sheet-close');
    await wait();
    expect(Object.keys(store.get().sessions)).toHaveLength(4);
    await press('impx-undo');
    await press('impx-remove');
    await wait();
    expect(Object.keys(store.get().sessions)).toEqual(Object.keys(DAY));
    await press('toast-action');
    await wait();
    expect(Object.keys(store.get().sessions)).toHaveLength(4);
    expect(Object.keys(store.get().del || {}).filter((k) => store.get().sessions[k])).toEqual([]); // or the backup would delete them again
  });
  test('See them opens History on the import’s month', async () => {
    await open();
    await choose({ name: 'a.csv', text: csv([row('2025-03-04', 'Old day', 'Squat (Barbell)', 180, 3)]) });
    await press('impx-go');
    await wait();
    await press('impx-last-row');
    await press('impx-see');
    await wait();
    expect(screen.getByText('March')).toBeTruthy();
  });
  test('export: a file for each, and None yet when there is nothing', async () => {
    await open();
    await press('impx-out-meets');
    expect(files.shareText).toHaveBeenCalledWith(`kinbar-meets-${TODAY}.csv`, expect.stringMatching(/Fall Open/));
    await screen.unmount();
    await open({ ...planned(), meets: [] }, {});
    files.shareText.mockClear();
    expect(text('impx-out-workouts-value')).toBe('None yet');
    await fireEvent.press(screen.getByTestId('impx-out-workouts'));
    expect(files.shareText).not.toHaveBeenCalled();
  });
  test('two imports: Undo of the second leaves the first', () => {
    const c = (d) => coachWith(d);
    const base = { profile: planned(), sessions: DAY, del: {} };
    const one = withImport(base, planImport(c(base), readFile(STRONG.text)), TODAY);
    const was = one.profile.lastImport;
    const p2 = planImport(c(one), readFile(csv([row('2026-12-07', 'New day', 'Squat (Barbell)', 200, 3)])));
    const two = withImport(one, p2, TODAY);
    const back = withoutImport(two, T0, Object.keys(p2.sessions), was);
    expect(Object.keys(back.sessions).sort()).toEqual(Object.keys(one.sessions).sort());
    expect(back.profile.lastImport).toEqual(was);
    expect(imported(back)).toHaveLength(3);
  });
});
