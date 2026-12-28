import React from 'react';
import { BackHandler } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import App from '../App';
import { createCoach } from '../src/coach';
import { createStore } from '../src/data/store';
import { convertUnits } from '../src/data/units';
import { defaults, setupPatch } from '../src/setup/model';
import { addDays } from '../src/plan/rules';
import { meetSoon } from '../src/plan/settings';
import { drawn } from '../test-utils/layers';
import { blankResult, resultModel, resultPatch } from '../src/meet/model';
import { addOwnPatch, resumePlanPatch } from '../src/program/plans';
import { draftOf, edit, emptyDraft, setTarget, toProgram, weekDraft } from '../src/program/own';
import { liftWeights } from '../src/routines/weights';
import { withLift } from '../src/routines/logic';
import { isOver } from '../test-utils/layers';
import { closeFocus } from '../src/workout/nav';

// Free sessions, your own programs, attempts and meet results (Workout redesign, part 4).
const at = (iso) => new Date(iso + 'T18:00').getTime();
const START = '2026-12-02'; // a Wednesday
const MAXES = { Squat: '200', Bench: '140', Deadlift: '240' };
const coachAt = (today, profile, sessions = {}) => {
  const c = createCoach({ now: () => at(today) });
  c.set({ data: { profile, sessions }, view: { tab: 'home', date: today, k: null, W: null } });
  return c;
};
const setUp = (a = {}, start = START) => {
  const c = coachAt(start, {});
  return { unit: 'kg', start: addDays(start, -2), ...setupPatch(c, { ...defaults(c, start), maxes: MAXES, ...a }, start) };
};
const memStorage = () => {
  const mem = new Map();
  return { getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v) };
};
async function openApp(today, profile, sessions = {}) {
  jest.setSystemTime(at(today));
  const store = createStore({ storage: memStorage(), now: () => Date.now() });
  await store.load();
  await store.putProfile(profile);
  for (const [k, v] of Object.entries(sessions)) await store.putSession(k, v);
  await render(<App store={store} />);
  await act(async () => {});
  await press('tab-Workout');
  return store;
}
const press = async (id) => {
  await fireEvent.press(screen.getByTestId(id));
  await act(async () => jest.advanceTimersByTime(400));
};
const has = (id) => !!screen.queryByTestId(id);
const words = (id) => [].concat(screen.getByTestId(id).props.children).join('');
const text = (id) => {
  const flat = (n) => (typeof n === 'string' ? n : n ? [].concat(n.children || []).map(flat).join('') : '');
  return flat(screen.getByTestId(id));
};
const type = async (id, v) => { await fireEvent.changeText(screen.getByTestId(id), v); await act(async () => {}); };

let backs;
beforeEach(() => {
  globalThis.__kinbarTest = false;
  jest.useFakeTimers({ now: at(START) });
  backs = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, f) => { backs.push(f); return { remove: () => { backs = backs.filter((x) => x !== f); } }; });
});
afterEach(() => {
  closeFocus();
  globalThis.__kinbarTest = true;
  jest.restoreAllMocks();
  jest.useRealTimers();
});
const phoneBack = async () => {
  let took = false;
  await act(async () => { took = [...backs].reverse().some((f) => f()); jest.advanceTimersByTime(400); });
  return took;
};

const MEET = '2026-12-12'; // a Saturday; the plan began 30 September
const AT = '2026-12-10';
const prep = (more = {}) => ({ ...setUp({ maxSrc: 'tested', bw: '92' }, '2026-09-30'), ...more });
const top = { '2026-11-28_A': { date: '2026-11-28', s: 'A', updated: 1, ex: { Squat: [{ w: 185, r: 1, e: 8 }] } } };
// Your own program running, Kinbar's plan paused.
const own = (d, start = START) => {
  let p = setUp({}, start);
  const { pid, patch } = addOwnPatch(coachAt(start, p), toProgram(d));
  p = { ...p, ...patch };
  return { ...p, ...resumePlanPatch(coachAt(start, p), pid, { fresh: true }) };
};

describe('attempts', () => {
  const open = async (profile = prep(), sessions = {}) => {
    const store = await openApp(AT, profile, sessions);
    await press(has('life-attempts') ? 'life-attempts' : 'wk-p-edit');
    if (!has('attempts-page')) await press('plan-attempts');
    return store;
  };
  const w = (l, i) => words(`att-${l}-${i}-w`);

  test('typing: the first key replaces, Next goes on to the next box, the tick saves', async () => {
    const store = await open();
    await press('att-Squat-0');
    for (const k of ['1', '7', '5']) await press(`key-${k}`);
    expect(words('keypad-value')).toBe('175');
    await press('key-next');
    expect(w('Squat', 0)).toBe('175');
    expect(screen.getByTestId('keypad-label')).toHaveTextContent(/^Squat 2nd/);
    await press('key-minus');
    await press('key-done');
    expect(has('keypad')).toBe(false);
    expect(store.get().profile.attempts.edits.Squat).toEqual([175, 190, 202.5]);
  });

  test('a weight no bar can hold is rounded; nothing typed changes nothing', async () => {
    const store = await open();
    await press('att-Bench-1');
    for (const k of ['1', '3', '6']) await press(`key-${k}`);
    await press('key-done');
    expect(w('Bench', 1)).toBe('135');
    const was = store.get().profile.attempts;
    await press('att-Bench-2');
    await press('key-del');
    await press('key-close');
    expect(store.get().profile.attempts).toEqual(was);
  });

  test('Back closes the number pad first, then the page; the tab bar steps aside for the pad', async () => {
    await open();
    expect(screen.getByTestId('tab-bar-room', { includeHiddenElements: true }).props.pointerEvents).not.toBe('none');
    await press('att-Squat-1');
    expect(screen.getByTestId('tab-bar-room', { includeHiddenElements: true }).props.pointerEvents).toBe('none');
    expect(await phoneBack()).toBe(true);
    expect(has('keypad')).toBe(false);
    expect(has('attempts-page')).toBe(true);
    await phoneBack();
    expect(has('attempts-page')).toBe(false);
  });

  test('on the phone the pad lies over the page, and no card lies over the numbers', async () => {
    await open();
    await press('att-Squat-1');
    const root = screen.toJSON() && screen.root;
    expect(isOver(root, 'keypad', 'att-Deadlift-2-w')).toBe(true);
    const all = drawn(root);
    const id = (x) => all.findLastIndex((e) => e.props.testID === x);
    // Whatever fills a box or the card is drawn before the number in it.
    const filled = (e) => { const st = [].concat(e.props.style || []).flat(9).filter(Boolean).reduce((a, b) => ({ ...a, ...b }), {}); return st.position === 'absolute' && st.left === 0 && st.right === 0 && st.top === 0; };
    const page = id('attempts-page');
    const late = all.slice(id('att-Deadlift-2-w') + 1, id('keypad')).filter(filled);
    expect(page).toBeGreaterThan(-1);
    expect(late).toHaveLength(0);
  });

  test('an opener you have not lifted lately: warned, Use puts it back, Keep takes the red away', async () => {
    const store = await open(prep(), top);
    const first = w('Squat', 0);
    await press('att-Squat-0');
    for (const k of ['1', '9', '5']) await press(`key-${k}`);
    await press('key-done');
    expect(text('att-Squat-flag-0')).toMatch(/Your opener is more than you’ve lifted in the last 3 weeks\./);
    expect(has('att-Squat-0-warn')).toBe(true);
    await press('att-Squat-keep-0');
    expect(has('att-Squat-0-warn')).toBe(false);
    await press('att-Squat-0');
    await press('key-plus');
    await press('key-done');
    await press('att-Squat-use-0');
    expect(+w('Squat', 0)).toBe(185);
    expect(+first).toBeLessThanOrEqual(185);
    expect(store.get().profile.attempts.edits.Squat[0]).toBe(185);
  });

  test('pounds: 5 lb a tap, and the other unit is kilos', async () => {
    const lb = convertUnits({ profile: prep(), sessions: {} }, 'lb').profile;
    await open(lb);
    const was = +w('Squat', 1);
    expect(was % 5).toBe(0);
    await press('att-Squat-1');
    expect(text('keypad-label')).toMatch(/ kg$/);
    await press('key-plus');
    await press('key-done');
    expect(+w('Squat', 1)).toBe(was + 5);
  });
});

describe('meet results', () => {
  const sheet = (...bad) => {
    const l = blankResult({ Squat: [180, 192.5, 202.5], Bench: [125, 135, 142.5], Deadlift: [217.5, 230, 242.5] });
    bad.forEach(([n, i]) => { l[n][i].good = false; });
    return l;
  };

  test('saved again with a miss: the max goes back to what it was before the meet', () => {
    const pr = { unit: 'kg', bw: 92, maxes: { Squat: 200, Bench: 140, Deadlift: 240 } };
    const one = { ...pr, ...resultPatch(pr, 'kg', { date: MEET }, sheet()) };
    expect(one.maxes).toEqual({ Squat: 202.5, Bench: 142.5, Deadlift: 242.5 });
    const two = { ...one, ...resultPatch(one, 'kg', { date: MEET }, sheet(['Squat', 2])) };
    expect(two.maxes).toEqual({ Squat: 200, Bench: 142.5, Deadlift: 242.5 });
    expect(two.meets).toHaveLength(1);
    // A max you typed after the meet is yours.
    const typed = { ...one, maxes: { ...one.maxes, Squat: 210 } };
    expect(resultPatch(typed, 'kg', { date: MEET }, sheet(['Squat', 2])).maxes.Squat).toBe(210);
  });

  test('a meet in pounds is compared in kilos', () => {
    const pr = { unit: 'kg', bw: 92, meets: [{ date: '2026-05-01', unit: 'lb', total: 1200 }] };
    expect(resultModel(pr, 'kg', sheet()).pr).toBe(43.2); // 1200 lb = 544.3 kg
    expect(resultModel({ ...pr, meets: [{ ...pr.meets[0], unit: 'kg', total: 600 }] }, 'kg', sheet()).pr).toBeNull();
  });

  test('the day after: marks, no total, a typed weight, save, see or edit, Undo', async () => {
    const store = await openApp('2026-12-13', prep());
    if (has('ask-dim')) await press('ask-dim');
    await press('life-results');
    const total = +text('res-total-n');
    expect(total).toBeGreaterThan(500);
    for (const i of [0, 1, 2]) await press(`res-Bench-${i}`);
    expect(text('res-total')).toMatch(/No total/);
    expect(text('res-need')).toMatch(/You need one good bench/);
    await press('res-Bench-0');
    expect(has('res-need')).toBe(false);
    // Left halfway: what you marked is still there.
    await press('results-page-back');
    await press('life-results');
    expect(screen.getByTestId('res-Bench-1').props.accessibilityLabel).toMatch(/no lift/);
    await press('res-Squat-2-w');
    for (const k of ['2', '1', '0']) await press(`key-${k}`);
    await press('key-done');
    await press('res-save');
    const pr = store.get().profile;
    expect(pr.meets[0]).toMatchObject({ date: MEET, unit: 'kg' });
    expect(pr.meets[0].lifts.Squat[2]).toMatchObject({ w: 210, good: true });
    expect(pr.maxes.Squat).toBe(210);
    expect(has('results-page')).toBe(false);
    // The Rest up card opens them again, and a correction takes the max back.
    await press('life-see-results');
    expect(has('results-page')).toBe(true);
    expect(text('res-Squat-2-w')).toMatch(/210/);
    await press('res-Squat-2');
    await press('res-save');
    expect(+store.get().profile.maxes.Squat).toBe(200);
    expect(store.get().profile.meets).toHaveLength(1);
    await press('toast-action');
    expect(store.get().profile.maxes.Squat).toBe(210);
    // Home and History-side numbers say the same.
    await press('tab-Home');
    expect(JSON.stringify(screen.toJSON())).toContain(String(store.get().profile.meets[0].total));
  });
});

describe('your own programs', () => {
  const three = () => {
    let d = { ...weekDraft(3), name: 'Block' };
    d = edit.block(d, 0, { weeks: 3 });
    return d;
  };

  test('a day taken out of the middle: the other days stay the days they were', () => {
    const p = toProgram(three());
    const d = draftOf(p);
    const q = toProgram(edit.removeDay(d, 0, 1), p);
    expect(q.days.map((x) => x.k)).toEqual([p.days[0].k, p.days[2].k]);
    // Two copies of one day never share a key.
    const twice = toProgram(edit.copyDay(d, 0, 0), p);
    expect(new Set(twice.days.map((x) => x.k)).size).toBe(4);
  });

  test('blocks: copy, rename, more weeks, remove and Undo', async () => {
    const store = await openApp(START, own(three()));
    await press('wk-p-edit');
    await press('plan-settings');
    await press('own-week-more');
    expect(text('own-weeks')).toMatch(/^4 weeks/);
    await press('own-block-more');
    const ids = screen.root ? drawn(screen.root).map((e) => e.props.testID).filter((x) => /^own-/.test(x || '')) : [];
    expect(ids).toEqual(expect.arrayContaining(['own-block-copy', 'own-block-rename']));
    await press('own-block-copy');
    expect(has('own-block-1')).toBe(true);
    await press('own-block-more');
    await press('own-block-rename');
    await type('own-block-name', 'Heavy');
    await press('own-block-save');
    expect(text('own-block-1')).toBe('Heavy');
    await press('own-block-more');
    await press('own-block-remove');
    expect(has('own-block-1')).toBe(false);
    await press('toast-action');
    expect(text('own-block-1')).toBe('Heavy');
    await press('own-save');
    expect(store.get().profile.program.blocks.map((b) => [b.name, b.weeks])).toEqual([['Volume', 4], ['Heavy', 4]]);
  });

  test('a day: copy, take out, move a lift up, % and RPE keep their own number', async () => {
    const store = await openApp(START, own(three()));
    await press('wk-p-edit');
    await press('plan-settings');
    const n = store.get().profile.program.days.length;
    await press('own-day-0');
    await press('own-day-copy');
    expect(text('own-day-title')).toBe(`Day ${n + 1}`); // the copy opens
    await press('edit-cancel');
    await press('discard-go');
    expect(has(`own-day-${n}`)).toBe(false); // Cancel takes the copy back too
    await press('own-day-0');
    await press('own-day-copy');
    await press('edit-update');
    expect(has(`own-day-${n}`)).toBe(true);
    await press('own-day-0');
    await fireEvent(screen.getByTestId('ed-Bench press-name'), 'accessibilityAction', { nativeEvent: { actionName: 'moveUp' } });
    await press('ed-Squat-flip');
    expect(has('ed-Squat-e-0')).toBe(true);
    await press('ed-Squat-flip'); // and straight back: the same numbers
    expect(has('ed-Squat-p-0')).toBe(true);
    await press('edit-update');
    expect(text('own-day-0')).toMatch(/^Day 1Bench/);
    await press(`own-day-${n}`);
    await press('own-day-remove');
    expect(has(`own-day-${n}`)).toBe(false);
    await press('own-save');
    expect(store.get().profile.program.days).toHaveLength(n);
    const pct = { n: 'Squat', sets: 4, reps: '5', tgt: 'pct', pct: 70 };
    expect(setTarget(setTarget(pct, 'rpe'), 'pct').tgt).toBe('pct');
  });

  test('a program without a lift in a block says which one; nothing is saved', async () => {
    const store = await openApp(START, own(edit.addBlock(three())));
    const before = JSON.stringify(store.get().profile.program);
    await press('wk-p-edit');
    await press('plan-settings');
    await press('own-week-more');
    await press('own-save');
    expect(has('own-build')).toBe(true);
    expect(JSON.stringify(store.get().profile.program)).toBe(before);
  });

  test('leaving the meet plan close to the meet asks first; staying changes nothing', async () => {
    let p = prep();
    const { pid, patch } = addOwnPatch(coachAt(AT, p), toProgram(three()));
    p = { ...p, ...patch };
    expect(meetSoon(coachAt(AT, p), AT)).toBe(MEET);
    expect(meetSoon(coachAt('2026-10-05', p), '2026-10-05')).toBeNull();
    const store = await openApp(AT, p);
    await press('wk-p-edit');
    await press('plan-switch');
    await press(`prog-${pid}`);
    await press('prog-go');
    expect(has('prog-warn')).toBe(true);
    await press('prog-stay');
    expect(store.get().profile.program.kinbar).toBeTruthy();
    await press('prog-go');
    await press('prog-anyway');
    expect(store.get().profile.program.pid).toBe(pid);
  });

  test('empty draft: nothing to copy, three empty days', () => {
    expect(emptyDraft('x').blocks[0].days).toHaveLength(3);
  });
});

describe('free sessions', () => {
  const RT = [{ id: 'r1', name: 'Hotel gym', at: 1, ex: [{ n: 'Goblet squat', sets: 3, reps: '8–12' }, { n: 'Barbell row', sets: 3, reps: '6–8' }] }];
  const clock = () => at(START);

  test('your own weight on a routine lift: on the page, in the log, and in the other unit', async () => {
    const r = withLift(RT[0], 1, { kg: 80 });
    const p = { ...setUp(), routines: [r] };
    expect(liftWeights(coachAt(START, p), clock, r)[1]).toEqual({ w: 80, kg: '80 kg' });
    const lb = convertUnits({ profile: p, sessions: {} }, 'lb').profile;
    expect(lb.routines[0].ex[1].kg).toBeGreaterThan(170);
    expect(lb.routines[0].ex[0].kg).toBeUndefined();
    const store = await openApp(START, p);
    await press('wk-free');
    await press('wk-r-start');
    await act(async () => jest.advanceTimersByTime(3000));
    const live = Object.values(store.get().sessions).find((s) => s.live);
    expect(live.s).toBe('r-r1');
    expect(JSON.stringify(screen.toJSON())).toContain('"80"');
  });
});
