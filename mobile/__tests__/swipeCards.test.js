import { likePhone, phone, start, stop } from '../test-utils/debug';
import { isOver } from '../test-utils/layers';
import { cardHeight, foldAt } from '../src/workout/TabCards';

jest.mock('expo-sqlite/kv-store', () => require('../test-utils/debug').mockStorage());
jest.mock('expo', () => ({ ...jest.requireActual('expo'), reloadAppAsync: jest.fn(async () => {}) }));
jest.setTimeout(120000);

// Swiping (2026-12-30): the week's workouts as a stack on the Workout tab, the plan's weeks side by side.
let D;
let s;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const has = (id) => !!s.queryAllByTestId(id).length;
const last = (id) => { const a = s.queryAllByTestId(id); if (!a.length) throw new Error(`No ${id}`); return a.pop(); };
const press = async (id, ms = 400) => { const el = last(id); await D.T.act(async () => { D.T.fireEvent.press(el); await wait(ms); }); };
const text = (id) => last(id).props.children;
// A finger across the cards; v in px a second. dy goes first when the page is scrolled instead.
const swipe = async (id, dx, { v = 0, canceled = false } = {}) => {
  const g = last(id).props.gesture;
  await D.T.act(async () => {
    g.onActivate({ translationX: Math.sign(dx) * 6 });
    g.onUpdate({ translationX: dx });
    g.onFinalize({ translationX: dx, velocityX: v, canceled });
    await wait(60);
  });
};
const on = async (who) => {
  await D.run(`l-${who}`);
  await D.T.act(async () => { D.T.fireEvent(last('tab-pager'), 'layout', { nativeEvent: { layout: { width: 390, height: 800 } } }); await wait(50); });
  await press('tab-Workout');
};
const front = () => s.queryAllByTestId(/^wk-card-[A-Z]\d*$/).map((e) => e.props.testID).join();
const home = async (k) => { for (let i = 0; i < 4 && front() !== k; i++) await press('wk-dots'); expect(front()).toBe(k); };
const tall = (id) => require('react-native').StyleSheet.flatten(last(id).props.style).minHeight;

beforeAll(async () => {
  likePhone();
  phone().clear();
  phone().set('kinbar.debug.on', '1');
  D = await start();
  s = D.T.screen;
  await D.drive.waitFor('login', 8000);
});
afterEach(() => { expect(D.log.errors().filter((e) => !/act\(/.test(e))).toEqual([]); });
afterAll(stop);

test('workouts: a swipe goes to the next or the one before, and goes round', async () => {
  await on('train');
  const today = front();
  const seen = [today];
  const h = tall(today);
  for (let i = 0; i < 4; i++) {
    await swipe('wk-deck', -400);
    seen.push(front());
    expect(tall(front())).toBe(h); // every card is the same size
  }
  expect(new Set(seen).size).toBe(4);
  expect(seen[4]).toBe(today);
  await swipe('wk-deck', 400);
  expect(front()).toBe(seen[3]);
  // Another day that isn't done has a button back to today.
  await press('wk-dots');
  await swipe('wk-deck', -400);
  await press('wk-back-day');
  expect(front()).toBe(today);
});

test('a short drag goes back, a flick is enough, a touch the phone takes away does nothing', async () => {
  const today = front();
  await swipe('wk-deck', -60);
  expect(front()).toBe(today);
  await swipe('wk-deck', -400, { canceled: true });
  expect(front()).toBe(today);
  await swipe('wk-deck', -400, { v: 600 }); // flicked back at the end
  expect(front()).toBe(today);
  await swipe('wk-deck', -60, { v: -700 });
  expect(front()).not.toBe(today);
  await home(today);
});

test('two lifts, the rest on tap, also on the next card', async () => {
  const lifts = () => s.queryAllByLabelText(/ × /).length;
  const today = front();
  const few = lifts();
  const h = tall(front());
  await press('wk-more');
  expect(lifts()).toBeGreaterThan(few);
  expect(tall(front())).toBeGreaterThan(h);
  await swipe('wk-deck', -400);
  expect(last('wk-more').props.accessibilityState.expanded).toBe(true);
  await press('wk-more');
  await home(today);
  expect(lifts()).toBe(few);
});

test('the opened plan lies over the stack', async () => {
  await press('wk-p-edit');
  const root = (() => { let n = last('plan-screen'); while (n.parent) n = n.parent; return n; })();
  const { drawn } = require('../test-utils/layers');
  const ids = drawn(root).map((e) => e.props.testID);
  expect(ids.lastIndexOf('plan-screen')).toBeGreaterThan(Math.max(...ids.map((x, i) => (/^wk-(card|p-start)/.test(x || '') ? i : -1))));
  expect(isOver(root, 'plan-week', 'wk-up-next')).toBe(true);
});

test('weeks: a swipe, an edge, a stop at the end, and one tap back from far', async () => {
  expect(text('plan-week-title')).toBe('This week');
  const n = parseInt(String(text('plan-week-of')), 10);
  await swipe('plan-deck', -400);
  expect(text('plan-week-title')).toBe(`Week ${n + 1}`);
  await swipe('plan-deck', 400);
  expect(text('plan-week-title')).toBe('This week');
  await swipe('plan-deck', 400);
  expect(text('plan-week-title')).toBe(`Week ${n - 1}`);
  await press('plan-week-back');
  while (has('plan-week-next')) await press('plan-week-next', 40);
  const end = text('plan-week-title');
  await swipe('plan-deck', -300, { v: -900 });
  expect(text('plan-week-title')).toBe(end);
  await press('plan-week-back');
  expect(text('plan-week-title')).toBe('This week');
  await press('plan-back');
});

test('what folds, and how tall a card is', () => {
  const r = (n, done = 0) => ({ n, of: 3, done });
  expect(foldAt([r('A'), r(''), r('B'), r('C')], false)).toBe(0); // one hidden lift is not worth a tap
  expect(foldAt([r('A'), r(''), r('B'), r('C'), r('D')], false)).toBe(3);
  expect(foldAt([r('A', 3), r('B', 3), r('C', 1), r('D')], true)).toBe(0); // you're on one of the rest
  const b = { act: 'start', rows: [r('A'), r('B'), r('C'), r('D')] };
  expect(cardHeight(b, true) - cardHeight(b, false)).toBe(72);
});
