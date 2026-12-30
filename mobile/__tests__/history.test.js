// History (redesign 2026-12-29): the month, a past workout or meet with Edit and Delete, Records
// and Search. Every number comes from one list, so the pages, Home and the lift pages must agree.
import { BackHandler } from 'react-native';
import { render, screen, fireEvent, act, within } from '@testing-library/react-native';
import App from '../App';
import { createStore, STORAGE_KEY } from '../src/data';
import { createCoach } from '../src/coach';
import { liftPoints } from '../src/home/lifts';
import { draftOf, addRow, docWith, dropRow, liftsOf, putBack } from '../src/history/edit';
import { histRows, historyOf, monthModel, recordsModel, searchModel, startMonth, workoutModel } from '../src/history/logic';
import { resetRestTimer } from '../src/workout/appRest';
import { isOver } from '../test-utils/layers';

const TODAY = '2026-12-07';
const T0 = new Date(2026, 11, 7, 18, 0).getTime(); // Mon 7 Dec 2026, 6 pm local
const set = (w, r, e = 8) => ({ w, r, e });
const sess = (date, s, dn, ex, extra = {}) => ({ [`${date}_${s}`]: { date, s, dn, ex, updated: 1, dur: 50, ...extra } });
const DATA = {
  profile: { start: '2026-11-16', unit: 'lb' },
  sessions: {
    ...sess('2026-11-17', 'pushA', 'Push A', { 'Bench press': [set(185, 8), set(185, 8)], 'Overhead press': [set(115, 6)] }),
    ...sess('2026-11-24', 'pushA', 'Push A', { 'Bench press': [set(195, 6), set(195, 5)], 'Overhead press': [set(115, 6)] }),
    ...sess('2026-12-01', 'pushA', 'Push A', { 'Bench press': [set(205, 5), set(205, 5), set(205, 4)], 'Overhead press': [set(110, 6)], 'Pull-up': [set(0, 10)] }),
    ...sess('2026-12-03', 'legsA', 'Legs A', { Squat: [set(225, 6), set(225, 6)] }),
    ...sess('2026-12-07', 'pullA', 'Pull A', { 'Barbell row': [set(155, 8)] }, { live: true, start: T0 - 6e5 }),
  },
};
const ID = '2026-12-01_pushA';
const at = (w, good = true) => ({ w, good });
const MEET = { date: '2026-11-28', name: 'Fall Open', unit: 'kg', bw: 90, total: 520, dots: 340.5, gl: 70.2, was: { Squat: [180, 190] }, lifts: { Squat: [at(170), at(180), at(190)], Bench: [at(110), at(120), at(125, false)], Deadlift: [at(190), at(200), at(210)] } };
const PRO = { unit: 'kg', bw: 90, start: '2026-11-16', plan: { kind: 'off', start: '2026-11-16' }, maxes: { Squat: 190, Bench: 125, Deadlift: 210 }, maxSrc: {}, maxAt: '2026-11-28', maxLog: [{ at: '2026-11-16', maxes: { Squat: 180, Bench: 125, Deadlift: 210 }, src: {} }], meets: [MEET] };

function memStorage(initial = {}) {
  const mem = new Map(Object.entries(initial));
  return { mem, getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v) };
}
const press = (id) => fireEvent.press(screen.getByTestId(id));
const text = (id) => within(screen.getByTestId(id));
const wait = (ms) => act(async () => { jest.advanceTimersByTime(ms); });
const keys = async (s) => { for (const k of s) await press(`key-${k}`); };
async function openHistory(initial = DATA) {
  const storage = memStorage(initial ? { [STORAGE_KEY]: JSON.stringify(initial) } : {});
  const store = createStore({ storage, now: () => Date.now() });
  await render(<App store={store} />);
  await screen.findByTestId('screen-Home');
  await press('tab-More');
  await fireEvent.press(await screen.findByTestId('more-History'));
  await screen.findByTestId('screen-History');
  return store;
}
async function openPast(id = ID, initial = DATA) {
  const store = await openHistory(initial);
  await press(`hw-${id}`);
  return store;
}
const coachWith = (data) => createCoach({ now: () => T0, data, view: { date: TODAY, k: null } });
let backs;
// Android's Back button.
const hardware = () => act(async () => { [...backs].reverse().some((f) => f()); jest.advanceTimersByTime(400); });

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  resetRestTimer(null);
  backs = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, f) => { backs.push(f); return { remove: () => { backs = backs.filter((x) => x !== f); } }; });
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('what History works out', () => {
  const c = coachWith(DATA);

  test('newest first; a first log is no record, a clearly better one is', () => {
    expect(histRows(DATA)[0][0]).toBe('2026-12-07_pullA');
    const { by } = historyOf(c, DATA);
    expect(Object.keys(by[ID].pr)).toEqual(['Bench press']);
    expect(by['2026-11-17_pushA'].pr).toEqual({});
  });

  test('month: Monday first, trained days, total and the change to the same point last month', () => {
    expect(startMonth(c, DATA, TODAY)).toBe('2026-12');
    const mm = monthModel(c, DATA, '2026-12', TODAY);
    expect(mm.cells[0]).toBeNull(); // 1 Dec 2026 is a Tuesday
    expect(mm.cells[1]).toMatchObject({ day: 1, ids: [ID], pr: true });
    expect(mm.cells.find((x) => x && x.day === 7)).toMatchObject({ today: true, live: true });
    expect(mm.cells.find((x) => x && x.day === 8).future).toBe(true);
    expect(mm.count).toBe(2); // the one in progress isn't counted yet
    expect(mm.vol).toBe(205 * 14 + 110 * 6 + 225 * 12);
    expect(mm.changeText).toBe(''); // nothing in November up to the 7th to compare with
    expect(mm.rows.find((r) => r.id === ID)).toMatchObject({ day: '1', wd: 'Tue', name: 'Push A', line: 'Record · Bench 205 × 5', up: true });
    expect([mm.canPrev, mm.canNext]).toEqual([true, false]);
    const nov = monthModel(c, DATA, '2026-11', TODAY);
    expect([nov.canPrev, nov.canNext]).toEqual([false, true]);
  });

  test('a workout: its record, and the others against last time', () => {
    const w = workoutModel(c, DATA, ID, TODAY);
    expect(w).toMatchObject({ name: 'Push A', meta: 'Tue, Dec 1 · Week 3', versus: true });
    expect(w.head).toEqual({ bold: '50 min', rest: '5 sets · 3,530 lb lifted' });
    const by = Object.fromEntries(w.lifts.map((l) => [l.n, l]));
    expect(by['Bench press'].record).toBe(true);
    expect(by['Bench press'].right.text).toMatch(/^Est\. max \d/);
    expect(by['Bench press'].sets.map((s) => s.best)).toEqual([true, false, false]);
    expect(by['Overhead press'].right).toEqual({ text: '−5 lb', dir: 'down' });
    expect(by['Pull-up'].right.text).toBe('');
    expect(by['Pull-up'].sets[0].text).toBe('10 reps');
  });

  test('less weight on an easy day is no loss, and neither is a day made lighter', () => {
    const one = (e, extra) => {
      const d = { ...DATA, sessions: { ...sess('2026-11-24', 'a', 'A', { 'Overhead press': [set(50, 6, 6)] }), ...sess('2026-12-01', 'a', 'A', { 'Overhead press': [set(40, 6, e)] }, extra) } };
      return workoutModel(coachWith(d), d, '2026-12-01_a', TODAY).lifts[0].right.text;
    };
    expect(one(5)).toBe('');
    expect(one(6)).toBe('');
    expect(one(8)).toBe('−10 lb');
    expect(one(8, { lite: ['Overhead press'] })).toBe('');
  });

  test('records: three views, and a tie keeps the day it was first done', () => {
    const heavy = recordsModel(c, DATA, TODAY, 'heavy');
    expect(heavy.big.map((r) => [r.k, r.v, r.unit])).toEqual([['Squat', 225, 'lb × 6'], ['Bench press', 205, 'lb × 5']]);
    expect(heavy.big[1]).toMatchObject({ sub: 'Dec 1', fresh: true, id: ID });
    expect(heavy.more.find((r) => r.k === 'Overhead press')).toMatchObject({ v: 115, sub: 'Nov 17', fresh: false });
    expect(heavy.more.find((r) => r.k === 'Pull-up')).toMatchObject({ v: 10, unit: 'reps' });
    expect(recordsModel(c, DATA, TODAY, 'reps').big[1]).toMatchObject({ v: 8, unit: 'reps at 185 lb', sub: 'Nov 17' });
  });

  test('Est. max is the one Home and the lift page show', () => {
    const ps = liftPoints(c, 'Bench').filter((p) => p.id);
    const best = Math.max(...ps.map((p) => p.v));
    const r = recordsModel(c, DATA, TODAY, 'max').big.find((x) => x.k === 'Bench press');
    expect(Math.abs(r.v - best)).toBeLessThanOrEqual(0.25);
    expect(workoutModel(c, DATA, ID, TODAY).lifts[0].right.text).toBe(`Est. max ${Math.round(ps.find((p) => p.id === ID).v * 2) / 2}`);
  });

  test('search: one match shows its workouts, several show the lifts', () => {
    expect(searchModel(c, DATA, 'bench', '', TODAY).hits.map((h) => h.id)).toEqual([ID, '2026-11-24_pushA', '2026-11-17_pushA']);
    expect(searchModel(c, DATA, '', '', TODAY).lifts.map((l) => l.name).slice(0, 2)).toEqual(['Squat', 'Bench']);
    expect(searchModel(c, DATA, 'zzz', '', TODAY).none).toBe('zzz');
    expect(searchModel(c, DATA, '', 'Bench press', TODAY, 2)).toMatchObject({ more: true });
  });

  test('changing a workout keeps every other field and set as it was', () => {
    const doc = { ...DATA.sessions[ID], left: { 'Pull-up': 1 }, miss: { 'Bench press': [{ k: 3, w: 210 }] }, note: 'hi', fx: { 'Bench press': {}, Dip: {} } };
    const d = { ...DATA, sessions: { ...DATA.sessions, [ID]: doc } };
    const cc = coachWith(d);
    const x = historyOf(cc, d).by[ID];
    const draft = draftOf(cc, x);
    const same = docWith(doc, liftsOf(draft), T0);
    expect(same.ex).toEqual(doc.ex);
    expect(same.miss).toEqual(doc.miss);
    expect(same.left).toEqual(doc.left);
    expect(same.note).toBe('hi');
    const more = docWith(doc, liftsOf(draft.map((l, i) => (i ? l : addRow(l)))), T0);
    expect(more.left).toBeUndefined(); // the sets it counted on have changed
    expect(more.miss['Bench press'].map((m) => m.w)).toEqual([210, 210]); // one more like the last
    // Undo of a removed set keeps what was changed since.
    const gone = dropRow(draft, 0, 1);
    const later = gone.map((l, i) => (i ? l : { ...l, rows: l.rows.map((r, k) => (k ? r : { ...r, w: '200' })) }));
    const back = putBack(later, draft[0], 0, 1);
    expect(back[0].rows.map((r) => r.w)).toEqual(['200', '205', '205', '210']);
    expect(putBack(dropRow(draft, 2, 0), draft[2], 2, 0).map((l) => l.n)).toEqual(draft.map((l) => l.n));
  });
});

describe('the pages', () => {
  test('month, a day, Back to the month and Back to More', async () => {
    await openHistory();
    expect(screen.getByTestId('hist-month')).toBeTruthy();
    await press('hist-prev');
    expect(screen.getByTestId('hw-2026-11-24_pushA')).toBeTruthy();
    expect(screen.queryByTestId(`hw-${ID}`)).toBeNull();
    await press('hist-next');
    await press('hd-2026-12-03');
    expect(screen.getByRole('header', { name: 'Legs A' })).toBeTruthy();
    await press('back-History');
    expect(screen.queryByTestId('hist-workout')).toBeNull();
    await press('back-More');
    expect(screen.queryByTestId('screen-History')).toBeNull();
  });

  test('two workouts on one day ask which', async () => {
    await openHistory({ ...DATA, sessions: { ...DATA.sessions, ...sess('2026-12-01', 'arms', 'Arms', { 'Barbell curl': [set(60, 10)] }) } });
    await press('hd-2026-12-01');
    const s = text('hist-day-sheet');
    expect(s.getByText('Push A')).toBeTruthy();
    expect(s.getByText('Arms')).toBeTruthy();
  });

  test('Records and Search open a workout, and Back returns to them', async () => {
    await openHistory();
    await press('hist-records');
    await press('rec-mode-reps');
    expect(screen.getByTestId('rec-v-Bench press')).toHaveTextContent(/^8/);
    await press('rec-Bench press');
    expect(screen.getByRole('header', { name: 'Push A' })).toBeTruthy();
    await press('back-History');
    expect(screen.getByTestId('hist-records-page')).toBeTruthy();
    await press('back-History');
    await press('hist-search');
    await fireEvent.changeText(screen.getByTestId('hist-q'), 'squat');
    await press('hq-hit-2026-12-03_legsA');
    expect(screen.getByRole('header', { name: 'Legs A' })).toBeTruthy();
    await press('back-History');
    expect(screen.getByTestId('hist-q').props.value).toBe('squat');
    await press('hist-cancel');
    expect(screen.queryByTestId('hist-search-page')).toBeNull();
  });

  test('nothing yet: no Records, no Search, no sample number', async () => {
    await openHistory(null);
    expect(screen.getByTestId('hist-empty')).toBeTruthy();
    expect(screen.queryByTestId('hist-records')).toBeNull();
    expect(screen.queryByTestId('hist-count')).toBeNull();
  });

  test('a page lies over the one under it on Android too', async () => {
    await openPast();
    expect(isOver(screen.root, 'hist-edit', 'hist-records')).toBe(true);
    await press('hist-edit');
    expect(isOver(screen.root, 'hist-save', 'hl-Pull-up')).toBe(true);
  });
});

describe('Edit and Delete', () => {
  test('delete leaves a delete record, Undo brings it back whole', async () => {
    const store = await openPast();
    const was = store.getSession(ID);
    await press('hist-menu');
    await press('hist-delete');
    await wait(600);
    expect(store.getSession(ID)).toBeNull();
    expect(store.get().del[ID]).toBeTruthy();
    expect(screen.queryByTestId(`hw-${ID}`)).toBeNull();
    await press('toast-action');
    expect(store.getSession(ID).ex).toEqual(was.ex);
    expect(store.get().del[ID]).toBeUndefined();
    expect(screen.getByTestId(`hw-${ID}`)).toBeTruthy();
  });

  test('a new weight: nothing is saved before Save changes, then records follow, and Undo', async () => {
    const store = await openPast();
    await press('hist-edit');
    await press('hist-save');
    expect(store.getSession(ID).updated).toBe(1); // nothing changed: nothing to save
    await press('he-w-0-0');
    await keys('215');
    await press('key-done');
    expect(store.getSession(ID).ex['Bench press'][0].w).toBe(205);
    await press('hist-save');
    const d = store.getSession(ID);
    expect(d.ex['Bench press'].map((s) => s.w)).toEqual([215, 205, 205]);
    expect(d.updated).toBeGreaterThan(1);
    expect(d.dur).toBe(50);
    expect(screen.getByText('Workout updated')).toBeTruthy();
    await press('toast-action');
    expect(store.getSession(ID).ex).toEqual(DATA.sessions[ID].ex);
    expect(store.getSession(ID).updated).toBeGreaterThan(d.updated); // the backup takes the newest
  });

  test('0 reps is a miss, never a set with old reps', async () => {
    const store = await openPast();
    await press('hist-edit');
    await press('he-r-0-2');
    await keys('0');
    await press('key-done');
    await press('hist-save');
    const d = store.getSession(ID);
    expect(d.ex['Bench press']).toHaveLength(2);
    expect(d.miss['Bench press']).toEqual([{ k: 2, w: 205 }]);
    expect(within(screen.getByTestId('hws-Bench press-2')).getByText('205 missed')).toBeTruthy();
  });

  test('add a set, take one out with the pad, and Undo', async () => {
    const store = await openPast();
    await press('hist-edit');
    await press('he-add-0');
    expect(screen.getByTestId('he-0-3')).toBeTruthy();
    await press('he-w-0-1');
    await press('key-trash');
    expect(screen.getByText('Bench set 2 removed')).toBeTruthy();
    await press('toast-action');
    await press('hist-save');
    expect(store.getSession(ID).ex['Bench press'].map((s) => s.r)).toEqual([5, 5, 4, 4]);
  });

  test('Back closes the pad, then asks about unsaved changes; Discard changes nothing', async () => {
    const store = await openPast();
    await press('hist-edit');
    await press('he-w-0-0');
    await keys('300');
    await hardware();
    expect(screen.queryByTestId('key-1')).toBeNull();
    expect(screen.queryByTestId('hist-ask-sheet')).toBeNull();
    await hardware();
    expect(screen.getByTestId('hist-ask-sheet')).toBeTruthy();
    await press('hist-ask-drop');
    await wait(600);
    expect(screen.getByTestId('hist-edit')).toBeTruthy();
    expect(store.getSession(ID)).toEqual(DATA.sessions[ID]);
    // Nothing changed: Back just stops editing.
    await press('hist-edit');
    await press('hist-cancel-edit');
    expect(screen.queryByTestId('hist-ask-sheet')).toBeNull();
    expect(screen.getByTestId('hist-edit')).toBeTruthy();
  });

  test('hold a set in the finished workout: Remove set, with Undo', async () => {
    const store = await openPast();
    await fireEvent(screen.getByTestId('hws-Bench press-1'), 'longPress');
    await press('hist-hold-go');
    await wait(600);
    expect(store.getSession(ID).ex['Bench press']).toHaveLength(2);
    await press('toast-action');
    expect(store.getSession(ID).ex['Bench press']).toHaveLength(3);
  });

  test('two workouts on one day: changing the first keeps it first', async () => {
    const two = { ...DATA, sessions: {
      ...sess('2026-12-01', 'a', 'A', { 'Bench press': [set(200, 3, 9)] }, { start: T0 - 6 * 864e5 - 9e6, updated: 5 }),
      ...sess('2026-12-01', 'b', 'B', { 'Bench press': [set(150, 3, 9)] }, { start: T0 - 6 * 864e5, updated: 9 }),
    } };
    const c = coachWith(two);
    const order = () => liftPoints(c, 'Bench').map((p) => p.id).filter(Boolean);
    const was = order();
    const late = { ...two, sessions: { ...two.sessions, '2026-12-01_a': { ...two.sessions['2026-12-01_a'], updated: T0 } } };
    c.set({ data: late });
    expect(order()).toEqual(was);
    expect(historyOf(c, late).list.map((x) => x.id)).toEqual(['2026-12-01_b', '2026-12-01_a']);
  });
});

describe('meets', () => {
  const all = () => ({ profile: PRO, sessions: DATA.sessions });
  const id = `meet-${MEET.date}`;
  test('attempts, misses, scores, and its record', async () => {
    const d = all();
    const w = workoutModel(coachWith(d), d, id, TODAY);
    expect(w.head).toEqual({ bold: '520 kg total', rest: '8 of 9 good' });
    expect(w.lifts[1].sets.map((s) => [s.text, s.out])).toEqual([['110', false], ['120', false], ['125', true]]);
    expect(w.scores).toEqual([['DOTS', '340.5'], ['IPF GL', '70.2']]);
  });

  test('an attempt changed: total and maxes follow, Undo puts all of it back', async () => {
    const store = await openHistory(all());
    await press('hist-prev');
    await press(`hw-${id}`);
    await press('hist-edit');
    await press('he-good-0-2'); // the 190 squat was no lift after all
    await press('hist-save');
    let pr = store.get().profile;
    expect(pr.meets[0].total).toBe(510);
    expect(pr.maxes).toEqual({ Squat: 180, Bench: 125, Deadlift: 210 });
    expect(pr.maxLog).toEqual(PRO.maxLog);
    await press('toast-action');
    pr = store.get().profile;
    expect(pr.meets).toEqual([MEET]);
    expect(pr.maxes).toEqual(PRO.maxes);
  });

  test('a meet deleted takes its maxes along, and Undo', async () => {
    const store = await openHistory(all());
    await press('hist-prev');
    await press(`hw-${id}`);
    await press('hist-menu');
    await press('hist-delete');
    await wait(600);
    expect(store.get().profile.meets).toEqual([]);
    expect(store.get().profile.maxes.Squat).toBe(180);
    expect(store.get().profile.maxAt).toBe('2026-11-16');
    await press('toast-action');
    expect(store.get().profile.meets).toEqual([MEET]);
    expect(store.get().profile.maxes).toEqual(PRO.maxes);
    expect(store.get().profile.maxAt).toBe('2026-11-28');
  });
});
