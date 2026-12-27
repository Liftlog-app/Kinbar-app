import { likePhone, phone, start, stop } from '../test-utils/debug';

jest.mock('expo-sqlite/kv-store', () => require('../test-utils/debug').mockStorage());
jest.mock('expo', () => ({ ...jest.requireActual('expo'), reloadAppAsync: jest.fn(async () => {}) }));
jest.setTimeout(120000);

// Bugs Nheil found going through Home (2026-12-26), run in the whole app through the debug menu.
let D;
let s;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const press = async (id) => {
  const el = s.getAllByTestId(id).pop();
  await D.T.act(async () => { D.T.fireEvent.press(el); await wait(300); });
};
const words = (id) => [].concat(s.getAllByTestId(id).pop().props.children).join('');

beforeAll(async () => {
  likePhone();
  phone().clear();
  phone().set('kinbar.debug.on', '1');
  D = await start();
  s = D.T.screen;
  await D.drive.waitFor('login', 8000);
});
afterAll(stop);

test.each([
  ['the results page', async () => { await press('ask-results'); await press('ask-go'); await press('tab-Home'); }],
  ['the attempts page', async () => { await press('ask-dim'); await press('tab-Workout'); await press('wk-p-edit'); await press('plan-attempts'); await press('tab-Home'); }],
])('"I didn’t compete" works with %s left open', async (_, leave) => {
  await D.run('l-after');
  await wait(300);
  await leave();
  if (s.queryByTestId('ask-sheet')) {
    await press('ask-none');
    await press('ask-go');
  } else await press('life-none');
  expect(s.queryByTestId('debug-broken')).toBeNull();
  expect(D.log.errors()).toEqual([]);
  expect(words('life-recovery-title')).toBe('Rest up');
  await press('tab-Workout');
  expect(s.queryByTestId('results-page')).toBeNull();
  expect(s.queryByTestId('attempts-page')).toBeNull();
  await press('tab-Home');
});

test('a workout finished after midnight shows its result, then the new day takes over', async () => {
  await D.run('e-midnight');
  await D.run('a-workout');
  expect(words('hero-eyebrow')).toBe('Just finished');
  expect(s.queryByTestId('done-tick')).toBeTruthy();
  await D.A.jump(D.clock.appNow() + 5 * 36e5);
  await wait(300);
  expect(s.queryByTestId('done-tick')).toBeNull();
});

test('a max that stands still says why, on the lift page and in the menu', async () => {
  await D.run('l-train');
  await press('max-Deadlift');
  expect(words('lift-still')).toMatch(/1 to 6 reps at RPE 7 or harder/);
  const steps = require('../src/debug/inspect').maxes().flatMap((m) => m.steps);
  expect(steps.length).toBeGreaterThan(6);
  for (const x of steps) expect(x).toMatch(/max \d|max stays \(/);
  await D.run('l-rough');
  await press('max-Squat');
  expect(words('lift-still')).toMatch(/2 heavy sets confirm it/);
  await D.run('e-up');
  await press('max-Deadlift');
  expect(s.queryByTestId('lift-still')).toBeNull();
});

test('a rough max that dropped shows the drop in its row', () => {
  const React = require('react');
  const { LiftsCard } = require('../src/home/Cards');
  const { timeline } = require('../src/home/moment');
  const moment = { t: { get: () => 1e9 }, tl: timeline(null, 0), owed: false };
  const row = (delta) => ({ label: 'Squat', max: 210, delta, check: { n: 1, of: 2, ok: false } });
  const all = (el, out = []) => {
    if (Array.isArray(el)) el.forEach((x) => all(x, out));
    else if (el && el.props) { if (el.props.testID) out.push(el.props.testID); all(el.props.children, out); }
    return out;
  };
  const ids = (d) => all(LiftsCard.type({ lifts: [row(d)], unit: 'kg', gains: null, moment, onOpen: () => {}, isNew: false }));
  expect(React.isValidElement(LiftsCard.type({ lifts: [row(-5)], unit: 'kg', moment }))).toBe(true);
  expect(ids(-5)).toContain('max-Squat-d');
  expect(ids(0)).not.toContain('max-Squat-d');
});
