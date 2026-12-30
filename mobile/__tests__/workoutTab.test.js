import { likePhone, phone, start, stop } from '../test-utils/debug';

jest.mock('expo-sqlite/kv-store', () => require('../test-utils/debug').mockStorage());
jest.mock('expo', () => ({ ...jest.requireActual('expo'), reloadAppAsync: jest.fn(async () => {}) }));
jest.setTimeout(120000);

// The redesigned Workout tab (2026-12-27), in the whole app with the ready-made lifters: every
// card and its buttons, readiness, and starting from both tabs.
let D;
let s;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// A page behind another one counts too: readiness opens over Home from the Workout tab's side.
const find = (id) => { const a = s.queryAllByTestId(id); return a.length ? a : s.queryAllByTestId(id, { includeHiddenElements: true }); };
const last = (id) => { const a = find(id); if (!a.length) throw new Error(`No ${id}`); return a.pop(); };
const press = async (id, ms = 300) => {
  const el = last(id);
  await D.T.act(async () => { D.T.fireEvent.press(el); await wait(ms); });
};
const has = (id) => !!s.queryAllByTestId(id).length;
// The week is a stack of cards: turn it with the dots until this day is in front.
const toDay = async (k) => { for (let i = 0; i < 7 && !s.queryByTestId(`wk-card-${k}`); i++) await press('wk-dots', 400); if (!s.queryByTestId(`wk-card-${k}`)) throw new Error(`No card for ${k}`); };
const flat = (c) => (Array.isArray(c) ? c.map(flat).join('') : c == null || c === false ? '' : typeof c === 'object' ? flat(c.props.children) : String(c));
const words = (id) => flat(last(id).props.children);
const live = () => Object.values(D.W.world.store().get().sessions).filter((x) => x.live);
const on = async (who, tab = 'Workout') => {
  await D.run(`l-${who}`);
  // On a phone the pager is laid out, and then all three tabs are made.
  await D.T.act(async () => { D.T.fireEvent(last('tab-pager'), 'layout', { nativeEvent: { layout: { width: 390, height: 800 } } }); await wait(50); });
  await press(`tab-${tab}`);
};
const all = (el) => (typeof el === 'string' ? [el] : [flat(el.children.filter((c) => typeof c === 'string')), ...el.children.flatMap((c) => (typeof c === 'string' ? [] : all(c)))]);
const modal = () => { let n = last('start-fx'); while (n && !n.props.onRequestClose) n = n.parent; return n; };
// Does this View get a view of its own on the phone? The rules of React Native's ViewShadowNode.
const own = ({ props: p }) => {
  const st = require('react-native').StyleSheet.flatten(p.style) || {};
  return p.collapsable === false || !!(p.testID || p.nativeID || p.accessible || p.accessibilityElementsHidden || p.accessibilityViewIsModal || p.removeClippedSubviews)
    || !['auto', undefined].includes(p.importantForAccessibility) || ['box-only', 'none'].includes(p.pointerEvents || st.pointerEvents)
    || (st.opacity != null && st.opacity !== 1) || !!(st.transform && st.transform.length) || st.zIndex != null || st.display === 'none' || st.overflow === 'hidden'
    || (!!st.backgroundColor && st.backgroundColor !== 'transparent') || st.borderWidth != null || !!st.boxShadow;
};
const openApp = async () => { D = await start(); s = D.T.screen; };

beforeAll(async () => {
  likePhone();
  phone().clear();
  phone().set('kinbar.debug.on', '1');
  await openApp();
  await D.drive.waitFor('login', 8000);
});
afterEach(() => {
  delete globalThis.__kinbarMotion;
  expect(s.queryByTestId('debug-broken')).toBeNull();
  // React's own notes about act() are this file's, not the app's.
  expect(D.log.errors().filter((e) => !/act\(/.test(e))).toEqual([]);
});
afterAll(stop);

describe('the week', () => {
  test('a training day: the plan, the day, its lifts and one lime button', async () => {
    await on('train');
    expect(words('wk-p-name')).toMatch(/^Meet plan · /);
    expect(words('wk-p-week')).toMatch(/^Week 6 of \d+$/);
    expect(last('wk-dots').props.accessibilityLabel).toMatch(/^Workout \d of 4\. /);
    expect(words('wk-up-cap')).toBe('Today');
    expect(has('wk-meta')).toBe(false); // the lifts under it say it all
    expect(has('wk-p-start')).toBe(true);
    expect(has('wk-early')).toBe(false);
  });

  test('another day can be looked at, not started, and there is a way back', async () => {
    const today = words('wk-p-next-name');
    await toDay('D');
    expect(words('wk-p-next-name')).not.toBe(today);
    expect(has('wk-p-start')).toBe(false);
    await press('wk-back-day', 400);
    expect(words('wk-p-next-name')).toBe(today);
    expect(live()).toEqual([]);
  });

  test('a rest day offers the next session early; it belongs to today', async () => {
    await on('rest');
    expect(words('wk-up-cap')).toMatch(/^Up next · /);
    expect(has('wk-p-start')).toBe(false);
    await press('wk-early');
    await press('feel-start');
    expect(live()).toHaveLength(1);
    expect(live()[0].date).toBe(D.drive ? require('../src/coach').createCoach({ now: D.clock.appNow }).iso(new Date(D.clock.appNow())) : '');
  });

  test('a finished day has its tick and opens its summary', async () => {
    await on('train');
    await D.run('a-workout');
    await press('tab-Workout', 500);
    expect(last('wk-up-cap').props.children).not.toMatch(/^Done/);
    expect(has('wk-see')).toBe(false); // the week has moved on to the next day
    await toDay('B');
    expect(has('wk-done')).toBe(true);
    expect(words('wk-up-cap')).toMatch(/^Done/);
    await press('wk-see', 600);
    expect(has('finish-title')).toBe(true);
    await press('finish-done', 600);
    expect(has('finish-title')).toBe(false);
  });

  test('your own program shows its days without dates', async () => {
    await on('own');
    expect(words('wk-p-name')).toBe('Winter strength');
    expect(words('wk-p-next-name')).toMatch(/^Day \d/);
    await press('wk-p-start', 500);
    expect(has('feel-sheet')).toBe(false); // the answers don't change your own program
    expect(live()).toHaveLength(1);
  });
});

describe('readiness', () => {
  test('X and Back close it without starting, from the Workout tab', async () => {
    await on('train');
    await press('wk-p-start');
    expect(has('feel-sheet')).toBe(true);
    await press('feel-close');
    expect(has('feel-sheet')).toBe(false);
    expect(live()).toEqual([]);
    await press('wk-p-start');
    let m = last('feel-sheet');
    while (m && !(m.props && m.props.onRequestClose)) m = m.parent;
    await D.T.act(async () => { m.props.onRequestClose(); await wait(300); });
    expect(has('feel-sheet')).toBe(false);
    expect(live()).toEqual([]);
    expect(has('wk-p-start')).toBe(true);
  });

  test('from Home: X leaves you on Home, Start ends in the workout on the Workout tab', async () => {
    await on('train', 'Home');
    await press('hero-start');
    expect(find('feel-sheet')).toHaveLength(1);
    await press('feel-close');
    expect(find('feel-sheet')).toHaveLength(0);
    expect(D.drive.tabNow()).toBe('Home');
    expect(live()).toEqual([]);
    await press('hero-start');
    await press('feel-start', 600);
    expect(live()).toHaveLength(1);
    expect(D.drive.tabNow()).toBe('Workout');
    expect(has('focus')).toBe(true);
  });

  // Android moves a page's native children when a View above them starts or stops having a view of
  // its own. A Modal that is moved closes and opens again: Home flashed before the lime (build 30).
  test('from Home: nothing above the start animation is rebuilt when the tab changes under it', async () => {
    await on('train', 'Home');
    await press('hero-start');
    const above = () => { const out = []; for (let n = last('workout-session'); n; n = n.parent) if (n.type === 'View') out.push(n); return out; };
    const nodes = above();
    const was = nodes.map(own);
    await press('feel-start', 600);
    expect(D.drive.tabNow()).toBe('Workout');
    expect(above()).toHaveLength(nodes.length);
    expect(above().map(own)).toEqual(was);
  });

  test('a normal day is two taps: the normal answers are picked for you', async () => {
    await on('train');
    await press('wk-p-start');
    const planned = parseInt(words('feel-sets'), 10);
    for (const id of ['feel-sl-4', 'feel-so-4', 'feel-en-4']) expect(last(id).props.accessibilityState.checked).toBe(true);
    expect(words('feel-head')).toBe('Today: as planned');
    await press('feel-start', 600);
    expect(live()).toHaveLength(1);
    const { profile } = D.W.world.store().get();
    expect(profile.ready).toMatchObject({ sl: 4, so: 4, en: 4 });
    await press('focus-exit');
    expect(words('wk-meta')).toBe(`0 of ${planned} sets`);
  });

  test('the main and the second lift show their RPE, in the week, in readiness and in the log', async () => {
    await on('train');
    const home = [...new Set(all(last('wk-up-next')).filter((x) => /^\d+ × [\d–]+( @ [\d.]+)?$/.test(x)))];
    expect(home.filter((x) => / @ /.test(x)).length).toBeGreaterThan(1);
    await press('wk-p-start');
    const ready = all(last('feel-lifts'));
    for (const x of home) expect(ready).toContain(x);
    await press('feel-start', 600);
    const logged = [0, 1].map((i) => words(`ltag-${i}`));
    for (const t of logged) expect(t).toMatch(/@ [\d.]+/);
  });

  test('readiness is asked at every start, from both tabs, and remembers today', async () => {
    await on('train', 'Home');
    await press('hero-start');
    await press('feel-sl-2', 60);
    await press('feel-close');
    await press('tab-Workout');
    await press('wk-p-start');
    expect(last('feel-sl-4').props.accessibilityState.checked).toBe(true); // closed: nothing was saved
    for (const id of ['feel-sl-2', 'feel-so-4', 'feel-en-2']) await press(id, 60);
    const lighter = parseInt(words('feel-sets'), 10);
    await press('feel-start', 600);
    const store = D.W.world.store();
    await D.T.act(async () => { await store.delSession(Object.keys(store.get().sessions).find((k) => store.get().sessions[k].live)); await wait(300); });
    if (has('focus-exit')) await press('focus-exit');
    await press('tab-Workout');
    await press('wk-p-start');
    expect(last('feel-sl-2').props.accessibilityState.checked).toBe(true);
    expect(parseInt(words('feel-sets'), 10)).toBe(lighter);
    // The full session anyway means the whole session, whatever was answered before.
    await press('feel-skip', 600);
    await press('focus-exit');
    expect(parseInt(words('wk-meta').split(' of ')[1], 10)).toBeGreaterThan(lighter);
    expect(words('wk-meta')).not.toMatch(/lighter/);
  });

  test('a rough day, but the full session anyway', async () => {
    await on('train');
    await press('wk-p-start');
    const planned = parseInt(words('feel-sets'), 10);
    for (const id of ['feel-sl-2', 'feel-so-2', 'feel-en-2']) await press(id, 60);
    await press('feel-skip', 600);
    await press('focus-exit');
    expect(words('wk-meta')).toBe(`0 of ${planned} sets`);
  });

  test('a rough day shows what comes off, and that is what you get', async () => {
    await on('train');
    await press('wk-p-start');
    const sets = parseInt(words('feel-sets'), 10);
    expect(words('feel-head')).toBe('Today: as planned');
    expect(find('feel-skip')).toHaveLength(0); // nothing to skip on a normal day
    for (const id of ['feel-sl-2', 'feel-so-4', 'feel-en-2']) await press(id, 60);
    expect(words('feel-head')).toBe('Today: lighter day');
    expect(parseInt(words('feel-sets'), 10)).toBeLessThan(sets);
    expect(words('feel-line')).toBe('Your maxes won’t drop');
    const less = parseInt(words('feel-sets'), 10);
    await press('feel-start', 600);
    await press('focus-exit');
    expect(words('wk-meta')).toBe(`0 of ${less} sets · lighter day`);
  });
});

describe('starting', () => {
  test('left halfway and opened again after the app was closed, the workout goes on', async () => {
    await on('train');
    await press('wk-p-start');
    await press('feel-start', 600);
    await press('tick-0-0');
    const was = live()[0];
    await press('focus-exit');
    expect(words('wk-up-cap')).toBe('In progress');
    expect(words('wk-meta')).toMatch(/^1 of \d+ sets$/);
    await wait(300);
    await openApp();
    await D.drive.waitFor('tab-Workout', 8000);
    await press('tab-Workout', 500);
    if (has('focus-exit')) await press('focus-exit');
    expect(live()[0]).toMatchObject({ start: was.start, date: was.date });
    expect(words('wk-meta')).toMatch(/^1 of \d+ sets$/);
    globalThis.__kinbarMotion = true;
    await press('wk-live', 60);
    expect(has('start-fx')).toBe(false); // the lime is for new sessions only
    await wait(600);
    expect(has('focus')).toBe(true);
  });

  test('the lime plays once, nothing skips it, and a double tap starts one workout', async () => {
    await on('train');
    globalThis.__kinbarMotion = true;
    await press('wk-p-start', 600);
    await D.T.act(async () => {
      const go = last('feel-start');
      D.T.fireEvent.press(go);
      D.T.fireEvent.press(go);
      await wait(20);
    });
    // Taps on the lime and Android's Back do nothing (Nheil 2026-12-27).
    const fx = last('start-fx');
    expect(fx.props.onStartShouldSetResponder()).toBe(true); // it takes the tap, so nothing under it does
    await D.T.act(async () => { D.T.fireEvent.press(fx); D.T.fireEvent(modal(), 'requestClose'); await wait(100); });
    expect(find('start-fx')).toHaveLength(1);
    await D.T.act(async () => { await wait(1800); });
    expect(has('start-fx')).toBe(false);
    expect(has('feel-sheet')).toBe(false);
    expect(live()).toHaveLength(1);
    expect(has('log-next')).toBe(true);
    await press('log-next', 1200);
    expect(Object.values(live()[0].ex)[0]).toHaveLength(1);
  });
});

test('on a short phone a long session keeps a Start button above the tab bar', async () => {
  const { Dimensions } = require('react-native');
  const was = Dimensions.get('window');
  await D.T.act(async () => { Dimensions.set({ window: { width: 360, height: 640, scale: 2, fontScale: 1 }, screen: { width: 360, height: 640, scale: 2, fontScale: 1 } }); await wait(20); });
  await on('train');
  const size = async (height) => D.T.act(async () => { D.T.fireEvent(last('wk-up-next'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 312, height } } }); await wait(50); });
  await size(400);
  expect(has('wk-main-copy')).toBe(false);
  // The plan stands above the week, also here.
  const order = D.T.screen.getByTestId('screen-Workout');
  const seen = [];
  const walk = (n) => { if (!n || typeof n === 'string') return; if (n.props?.testID) seen.push(n.props.testID); (n.children || []).forEach(walk); };
  walk(order);
  expect(seen.indexOf('wk-p-edit')).toBeGreaterThan(-1);
  expect(seen.indexOf('wk-p-edit')).toBeLessThan(seen.indexOf('wk-up-next'));
  await size(640);
  await press('wk-main-copy');
  expect(has('feel-sheet')).toBe(true);
  await press('feel-close');
  await D.T.act(async () => { D.T.fireEvent.scroll(last('screen-Workout'), { nativeEvent: { contentOffset: { x: 0, y: 200 } } }); await wait(50); });
  expect(has('wk-main-copy')).toBe(false);
  await D.T.act(async () => { Dimensions.set({ window: was, screen: was }); await wait(20); });
});

describe('special cards', () => {
  test('missed days before a meet: no choice, back in at this week', async () => {
    await on('missedmeet');
    expect(words('life-missed')).toMatch(/^You missed \d+ days$/);
    expect(has('life-stay')).toBe(false);
    expect(words('life-back')).toMatch(/^Back in at week \d+$/);
    await press('life-back');
    expect(has('life-missed')).toBe(false);
    expect(has('wk-up-next')).toBe(true);
  });

  test('missed days with no meet: the bar follows your choice', async () => {
    await on('missed');
    const at = words('wk-p-week');
    await press('life-up');
    expect(words('wk-p-week')).not.toBe(at);
    await press('life-stay');
    expect(words('wk-p-week')).toBe(at);
    await press('life-up');
    await press('life-back');
    expect(has('life-missed')).toBe(false);
    expect(words('wk-p-week')).not.toBe(at);
  });

  test('meet week, training done, and meet day: your attempts', async () => {
    for (const who of ['ready', 'meetday']) {
      await on(who);
      expect(words('life-meet-title')).toBe(who === 'ready' ? 'Training done' : 'Meet day');
      expect(has('life-attempt-table')).toBe(who === 'meetday');
      await press('life-attempts', 500);
      expect(has('attempts-page')).toBe(true);
    }
  });

  test('after the meet: didn’t compete can be undone', async () => {
    await D.run('l-after');
    if (has('ask-dim')) await press('ask-dim');
    await press('tab-Workout');
    const before = JSON.stringify(D.W.world.store().get().profile.plan);
    await press('life-none');
    expect(words('life-recovery-title')).toBe('Rest up');
    await D.T.act(async () => { D.T.fireEvent.press(s.getAllByText('Undo').pop()); await wait(300); });
    expect(JSON.stringify(D.W.world.store().get().profile.plan)).toBe(before);
    expect(has('life-none')).toBe(true);
    await press('life-results', 500);
    expect(has('results-page')).toBe(true);
  });

  test('after a logged meet: rest up, the recovery week, recovery done', async () => {
    await on('raced');
    expect(words('life-meet-total')).toMatch(/^\d/);
    expect(has('life-see-results')).toBe(true);
    await on('recovery');
    expect(last('wk-dots').props.accessibilityLabel).toMatch(/ of 3\. /);
    expect(has('life-after')).toBe(true);
    await on('recdone');
    expect(words('life-recovery-title')).toBe('Recovery done');
    expect(has('wk-p-start')).toBe(false);
  });

  test('a finished block and a finished program', async () => {
    await on('block');
    expect(words('life-block-title')).toBe('Hypertrophy block done');
    await press('life-next', 500);
    expect(D.drive.pagesUp().join()).toMatch(/next/);
    await on('owndone');
    expect(words('life-done-title')).toBe('Program finished');
    await press('life-done-again');
    await press('life-done-go', 500);
    expect(words('wk-p-week')).toMatch(/^Week 1 of/);
  });
});

test('names under the plan bar never run into each other', () => {
  const { namesFor } = require('../src/workout/TabCards');
  const blocks = [['Volume', 6], ['Strength', 6], ['Peak', 3], ['Taper', 1]];
  for (const [inner, scale] of [[310, 1], [240, 1], [240, 1.6]]) {
    const all = namesFor(blocks, (inner - 12) / 16, inner, scale);
    expect(all[all.length - 1].name).toBe('Taper');
    all.forEach((b, i) => { if (i) expect(all[i - 1].x + all[i - 1].name.length * 6.6 * scale).toBeLessThanOrEqual(b.x); });
  }
});
