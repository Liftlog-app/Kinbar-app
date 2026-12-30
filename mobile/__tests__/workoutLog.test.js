import { likePhone, phone, start, stop } from '../test-utils/debug';
import { isOver } from '../test-utils/layers';

jest.mock('expo-sqlite/kv-store', () => require('../test-utils/debug').mockStorage());
jest.mock('expo', () => ({ ...jest.requireActual('expo'), reloadAppAsync: jest.fn(async () => {}) }));
// Every buzz, with how many sets were saved when it came.
jest.mock('../src/device/haptics', () => ({ ...jest.requireActual('../src/device/haptics'), buzz: (n) => { (globalThis.__buzz = globalThis.__buzz || []).push([n, globalThis.__saved ? globalThis.__saved() : 0]); } }));
// How often the day is worked out: the slow part of a tap.
jest.mock('../src/workout/logModel', () => {
  const real = jest.requireActual('../src/workout/logModel');
  return { ...real, logModel: (...a) => { globalThis.__models = (globalThis.__models || 0) + 1; return real.logModel(...a); } };
});
jest.setTimeout(120000);

// Part 2 of the redesign (2026-12-27), in the whole app: logging, every button of the log, ending,
// the summary and going on after it.
let D;
let s;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const find = (id) => { const a = s.queryAllByTestId(id); return a.length ? a : s.queryAllByTestId(id, { includeHiddenElements: true }); };
const last = (id) => { const a = find(id); if (!a.length) throw new Error(`No ${id}`); return a.pop(); };
const fire = async (id, what, ms = 60, arg) => { const el = last(id); await D.T.act(async () => { D.T.fireEvent(el, what, arg); await wait(ms); }); };
const press = (id, ms) => fire(id, 'press', ms);
const hold = (id) => fire(id, 'longPress');
const has = (id) => !!s.queryAllByTestId(id).length;
const flat = (c) => (Array.isArray(c) ? c.map(flat).join('') : c == null || c === false ? '' : typeof c === 'object' ? flat(c.props.children) : String(c));
const words = (id) => flat(last(id).props.children);
const store = () => D.W.world.store();
const live = () => Object.values(store().get().sessions).find((x) => x.live);
const val = (f, i, k) => words(`val-${f}-${i}-${k}`);
const weights = (i, n) => Array.from({ length: n }, (_, k) => val('w', i, k));
const keys = async (...ks) => { for (const k of ks) await press(`key-${k}`, 10); };
const type = async (id, text) => { await press(id); await keys(...[...text].map((c) => (c === '.' ? 'dot' : c))); };
// Set f of a set to a number and log it.
const logAs = async (i, k, v) => {
  for (const [f, t] of Object.entries(v)) await type(`cell-${f}-${i}-${k}`, String(t));
  await press('key-done', 80);
};
const begin = async (who = 'train') => {
  await D.run(`l-${who}`);
  await D.T.act(async () => { D.T.fireEvent(last('tab-pager'), 'layout', { nativeEvent: { layout: { width: 390, height: 800 } } }); await wait(50); });
  await press('tab-Workout', 200);
  await press('wk-p-start', 200);
  if (has('feel-start')) await press('feel-start', 400);
  if (!has('focus')) throw new Error('The log did not open');
};
const openApp = async () => { D = await start(); s = D.T.screen; };
const page = () => { let n = last('focus'); while (n && !n.props.onRequestClose) n = n.parent; return n; };

beforeAll(async () => {
  likePhone();
  phone().clear();
  phone().set('kinbar.debug.on', '1');
  await openApp();
  await D.drive.waitFor('login', 8000);
});
afterEach(() => {
  expect(s.queryByTestId('debug-broken')).toBeNull();
  expect(D.log.errors().filter((e) => !/act\(/.test(e))).toEqual([]);
});
afterAll(stop);

describe('logging', () => {
  test('the page: name, clock, sets, volume, one lime button; last time and RPE in the rows', async () => {
    await begin();
    expect(words('list-title')).toBe(live().dn);
    expect(words('list-clock')).toMatch(/^\d+:\d\d$/);
    expect(words('list-sets')).toBe('0 of 13 sets');
    expect(words('list-volume')).toBe('0 kg');
    expect(words('ltag-0')).toBe('4 × 3 @ 6');
    expect(has('log-next')).toBe(true);
    expect(has('rest-bar')).toBe(false);
    expect(has('focus-photo')).toBe(false);
  });
  test('Log set starts the rest timer and says how it went; the rest buttons work', async () => {
    const w = val('w', 0, 0);
    await press('log-next');
    expect(words('list-sets')).toBe('1 of 13 sets');
    expect(words('log-verdict')).toBe('On target');
    expect(words('log-said')).toBe('Set 1 logged');
    expect(live().ex.Deadlift).toEqual([expect.objectContaining({ w: +w, r: 3 })]);
    const sec = () => { const [a, b] = words('rest-left').split(':'); return a * 60 + +b; };
    const was = sec();
    await press('rest-plus');
    expect(sec() - was).toBeGreaterThanOrEqual(13);
    await press('rest-minus');
    await press('rest-skip');
    expect(has('rest-bar')).toBe(false);
    expect(has('log-next')).toBe(true);
  });
  test('a logged set buzzes once, with the tap, and the day is worked out once', async () => {
    const n = () => Object.values(live().ex || {}).flat().length;
    globalThis.__saved = n;
    const had = n();
    const k = had; // the next set of the first lift
    globalThis.__buzz = [];
    globalThis.__models = 0;
    await press(`tick-0-${k}`, 400);
    expect(n()).toBe(had + 1);
    // Before anything is saved or drawn, and nothing comes after it.
    expect(globalThis.__buzz).toEqual([[30, had]]);
    expect(globalThis.__models).toBe(1);
    globalThis.__models = 0;
    await press(`tick-0-${k}`, 400);
    expect(n()).toBe(had);
    expect(globalThis.__models).toBeLessThanOrEqual(2);
    globalThis.__saved = null;
    if (has('rest-skip')) await press('rest-skip');
  });
  test('typing: a harder set lowers the next ones by 10% at most, an easy one adds 2.5% at most', async () => {
    const w = +val('w', 0, 1);
    await logAs(0, 1, { e: '10' });
    expect(words('log-verdict')).toBe('Harder than planned');
    const next = +val('w', 0, 2);
    expect(next).toBeLessThan(w);
    expect(next).toBeGreaterThanOrEqual(w * 0.9 - 1.25);
    expect(words('rest-why')).toMatch(new RegExp(`^Next sets ${next} kg, was ${w}$`));
    // Corrected to what was planned, the next ones go back.
    await logAs(0, 1, { e: '6' });
    expect(+val('w', 0, 2)).toBe(w);
  });
  test('a weight you change carries to the sets after it, and one you typed yourself stays', async () => {
    const w = +val('w', 0, 2);
    await type('cell-w-0-3', String(w - 20));
    await press('key-close');
    await logAs(0, 2, { w: w - 10 });
    expect(weights(0, 4).slice(2).map(Number)).toEqual([w - 10, w - 20]);
    expect(words('log-verdict')).toBe('▼ 10 kg under target');
  });
  test('the tick logs, and taps again to unlog with your numbers kept', async () => {
    await press('tick-1-0');
    expect(live().ex['Larsen press']).toHaveLength(1);
    const w = val('w', 1, 0);
    await press('tick-1-0');
    expect(live().ex['Larsen press']).toBeUndefined();
    expect(val('w', 1, 0)).toBe(w);
    expect(words('toast')).toMatch(/Set 1 unlogged/);
  });
  test('0 reps is a miss: red in the table, 10% lighter after it, and no rep is saved', async () => {
    const w = +val('w', 1, 0);
    await logAs(1, 0, { r: '0' });
    expect(words('log-verdict')).toBe('Missed');
    expect(live().ex['Larsen press']).toEqual([]);
    expect(live().miss['Larsen press']).toEqual([{ k: 0, w }]);
    expect(last('tick-1-0').props.accessibilityLabel).toMatch(/missed/i);
    expect(+val('w', 1, 1)).toBeLessThan(w);
    // Fixed: it was a real set after all.
    await logAs(1, 0, { r: '5' });
    expect(live().miss).toBeUndefined();
    expect(+val('w', 1, 1)).toBe(w);
  });
  test('hold a set: Remove asks once, Undo puts it back where it was', async () => {
    await hold('cell-w-1-0');
    expect(has('remove-sheet')).toBe(true);
    await press('remove-go', 400);
    expect(live().ex['Larsen press']).toBeUndefined();
    expect(find('lrow-1-2')).toHaveLength(0);
    await press('toast-action');
    expect(find('lrow-1-2').length).toBeGreaterThan(0);
    expect(live().ex['Larsen press']).toHaveLength(1);
  });
  test('add a set, log it, take it out with the pad’s bin', async () => {
    await press('ladd-1');
    expect(find('lrow-1-3').length).toBeGreaterThan(0);
    await press('tick-1-3');
    await press('cell-w-1-3');
    await press('key-trash', 400);
    expect(find('lrow-1-3')).toHaveLength(0);
  });
  test('the steps, Next and a number that doesn’t fit', async () => {
    const w = +val('w', 1, 1);
    await press('cell-w-1-1');
    await press('key-plus');
    expect(+words('keypad-value')).toBeGreaterThan(w);
    await press('key-minus');
    expect(+words('keypad-value')).toBe(w);
    await press('key-next');
    await keys('1', '2', '3');
    expect(words('keypad-value')).toBe('12');
    await press('focus-away');
    expect(has('keypad')).toBe(false);
    expect(val('r', 1, 1)).toBe('12');
  });
  test('the how-to opens from the name; the X leaves and the workout goes on', async () => {
    await press('lname-0');
    expect(has('cues-sheet')).toBe(true);
    await press('cues-done', 400);
    await press('focus-exit', 400);
    expect(has('focus')).toBe(false);
    expect(live()).toBeTruthy();
    expect(words('wk-meta')).toMatch(/^4 of 13 sets/);
  });
  test('closed and opened again, everything is where it was, typed numbers too', async () => {
    const was = live();
    await openApp();
    await D.drive.waitFor('mini-bar', 8000);
    await press('mini-bar', 400);
    expect(words('list-sets')).toBe('4 of 13 sets');
    expect(val('r', 1, 1)).toBe('12');
    expect(live()).toEqual(was);
  });
  test('swap a lift for today: done sets stay with the new name, Undo brings the old one back', async () => {
    await press('lswap-1', 200);
    expect(has('lib-sheet')).toBe(true);
    const pick = D.drive.testIDs().find((t) => /^lib-[A-Z][a-z]/.test(t));
    await press(pick, 600);
    const now = Object.keys(live().ex).find((n) => n !== 'Deadlift');
    expect(now).not.toBe('Larsen press');
    expect(words('ltag-1')).toMatch(/swapped from Larsen press$/);
    await press('toast-action');
    expect(live().ex['Larsen press']).toHaveLength(1);
  });
});

describe('ending', () => {
  test('Finish asks when sets are left, Done in the summary closes it', async () => {
    await press('end-top');
    expect(words('end-top')).toMatch(/Sure\?|Finish/);
    expect(live()).toBeTruthy();
    await press('end-top', 400);
    expect(live()).toBeUndefined();
    expect(has('finish-view')).toBe(true);
    expect(words('finish-facts')).toMatch(/4 of 13 sets/);
    expect(has('keep-going')).toBe(true);
    // On the phone the log's dock once lay over the summary: Keep going and Done were under it.
    expect(isOver(page(), 'keep-going', 'log-dock')).toBe(true);
    expect(isOver(page(), 'finish-done', 'log-dock')).toBe(true);
  });
  test('Keep going: the same sets, the clock goes on, and the max is worked out again at the end', async () => {
    const d = Object.values(store().get().sessions).sort((a, b) => b.end - a.end)[0];
    expect(d.left).toBe(9);
    await press('keep-going', 500);
    expect(has('finish-view')).toBe(false);
    expect(words('list-sets')).toBe('4 of 13 sets');
    expect(live()).toMatchObject({ date: d.date, ex: d.ex });
    expect(live().left).toBeUndefined();
    // The time away isn't training time.
    expect(Math.abs((D.clock.appNow() - live().start) - (d.end - d.start))).toBeLessThan(3000);
    await press('tick-0-3');
    await press('end-top');
    await press('end-top', 400);
    expect(words('finish-facts')).toMatch(/5 of 13 sets/);
    await press('finish-done', 500);
    expect(has('focus')).toBe(false);
  });
  test('Home and the Workout tab open the same summary, both with Keep going', async () => {
    await press('tab-Home', 300);
    await press('hero-see', 300);
    const facts = words('finish-facts');
    expect(has('keep-going')).toBe(true);
    await press('finish-done', 400);
    await press('tab-Workout', 300);
    for (let i = 0; i < 7 && !has('wk-card-B'); i++) await press('wk-dots', 400);
    await press('wk-see', 300);
    expect(words('finish-facts')).toBe(facts);
    await press('finish-done', 400);
    await press('wk-keep-going', 600);
    expect(words('list-sets')).toBe('5 of 13 sets');
    // A whole workout ends on the lime button, and then there is nothing to go on with.
    for (let i = 0; i < 13 && has('log-next'); i++) {
      await press('log-next', 20);
      if (has('rest-skip')) await press('rest-skip', 20);
    }
    for (let i = 0; i < 4 && !has('finish'); i++) if (has('rest-skip')) await press('rest-skip', 20);
    expect(words('list-sets')).toBe('13 of 13 sets');
    // Finished lifts stay open. The arrow folds one away by hand, and opens it again.
    for (const i of [0, 1, 2]) expect(words(`ltag-${i}`)).not.toMatch(/best/);
    await press('lfold-0');
    expect(words('ltag-0')).toMatch(/^\d sets · best/);
    await press('lfold-0');
    expect(words('ltag-0')).not.toMatch(/best/);
    await press('finish', 400);
    expect(words('finish-facts')).toMatch(/· 13 sets ·/);
    expect(has('keep-going')).toBe(false);
    await press('finish-done', 500);
  });
  test('nothing logged: Finish says so and nothing ends', async () => {
    await begin();
    await press('end-top');
    expect(words('toast')).toMatch(/Log a set first/);
    expect(live()).toBeTruthy();
  });
  test('Undo after an added lift; changes are offered to keep, and Keep puts them in the plan', async () => {
    await press('ladd-2');
    await press('log-next');
    await fire('cell-w-2-0', 'press');
    await press('key-close');
    for (let k = 0; k < 4; k++) await logAs(2, k, { w: '60', r: '10', e: '7' });
    await press('end-top');
    await press('end-top', 400);
    expect(has('finish-keep')).toBe(true);
    const plan = JSON.stringify(store().get().profile.plan);
    await press('keep-yes', 100);
    expect(words('finish-keep')).toMatch(/Kept for next time/);
    expect(JSON.stringify(store().get().profile.plan)).not.toBe(plan);
    await press('finish-done', 500);
  });
});

test('a free session: its own summary, saved as a routine only when you say so', async () => {
  const free = async () => {
    await D.run('g-Workout-Summary of a free session');
    expect(D.ui.get().bad).toBe(false);
  };
  await free();
  expect(words('finish-plan')).toMatch(/still next|Nothing moved/);
  await press('finish-done', 500);
  expect((store().get().profile.routines || []).length).toBe(0);
  await free();
  await fire('wk-save-name', 'changeText', 20, 'Leg day');
  await press('wk-save-routine', 100);
  expect(has('finish-saved')).toBe(true);
  await press('finish-done', 500);
  expect(store().get().profile.routines.map((r) => r.name)).toEqual(['Leg day']);
  expect(Object.values(store().get().sessions).filter((d) => d.dn === 'Leg day')).toHaveLength(1);
});
