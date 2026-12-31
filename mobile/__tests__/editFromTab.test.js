import { likePhone, phone, start, stop } from '../test-utils/debug';

jest.mock('expo-sqlite/kv-store', () => require('../test-utils/debug').mockStorage());
jest.mock('expo', () => ({ ...jest.requireActual('expo'), reloadAppAsync: jest.fn(async () => {}) }));
jest.setTimeout(120000);

// The pencil on the Workout tab (2026-12-30): any workout still to come this week opens in the editor,
// and Cancel or Update lead back to the card it was on.
let D;
let s;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const has = (id) => !!s.queryAllByTestId(id).length;
const last = (id) => { const a = s.queryAllByTestId(id); if (!a.length) throw new Error(`No ${id}`); return a.pop(); };
const press = async (id, ms = 600) => { const el = last(id); await D.T.act(async () => { D.T.fireEvent.press(el); await wait(ms); }); };
const front = () => s.queryAllByTestId(/^wk-card-[A-Z]\d*$/).map((e) => e.props.testID).join();
const more = () => s.queryAllByTestId(/^ed-.*-more$/)[0].props.testID;
const profile = () => D.W.world.store().get().profile;
const on = async (who) => {
  await D.run(`l-${who}`);
  await D.T.act(async () => { D.T.fireEvent(last('tab-pager'), 'layout', { nativeEvent: { layout: { width: 390, height: 800 } } }); await wait(50); });
  await press('tab-Workout');
};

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

test('today: Cancel changes nothing, Update asks and Undo takes it back', async () => {
  await on('train');
  const card = front();
  const was = JSON.stringify(profile().plan.edits || []);
  await press('wk-edit');
  expect(has('day-edit')).toBe(true);
  expect(has('plan-screen')).toBe(false);
  // The plan's own lifts have a lock, the ones you can change don't.
  expect(s.queryAllByTestId(/^ed-.*-lock$/).map((e) => e.props.testID)).toEqual(['ed-Deadlift-lock', 'ed-Larsen press-lock']);
  await press('edit-cancel');
  expect(has('day-edit')).toBe(false);
  expect(front()).toBe(card);
  await press('wk-edit');
  await press(more());
  await press('edit-update');
  await press('keep-today', 900);
  expect(has('day-edit')).toBe(false);
  expect(front()).toBe(card);
  expect((profile().plan.edits || []).length).toBe(JSON.parse(was).length + 1);
  expect(s.queryAllByText('Saved for today').length).toBeGreaterThan(0);
  await press('toast-action');
  expect(JSON.stringify(profile().plan.edits || [])).toBe(was);
});

test('a later day opens itself and comes back to its own card', async () => {
  await press('wk-dots');
  const card = front();
  const k = card.replace('wk-card-', '');
  await press('wk-edit');
  await press(more());
  await press('edit-cancel');
  expect(has('discard-sheet')).toBe(true);
  await press('discard-go', 900);
  expect(front()).toBe(card);
  await press('wk-edit');
  await press(more());
  await press('edit-update');
  await press('keep-on', 900);
  expect(front()).toBe(card);
  const e = profile().plan.edits.slice(-1)[0];
  expect(JSON.stringify(e)).toContain(`"${k}"`);
});

test('a finished workout has no pencil', async () => {
  while (!has('wk-see')) await press('wk-dots');
  expect(has('wk-edit')).toBe(false);
});

test('your own program: its day opens, and saves', async () => {
  await on('own');
  const card = front();
  const was = JSON.stringify(profile().program);
  await press('wk-edit');
  expect(has('edit-lifts')).toBe(true);
  expect(s.queryAllByTestId(/^ed-.*-lock$/).length).toBe(0);
  await press(more());
  await press('edit-update', 900);
  expect(has('edit-lifts')).toBe(false);
  expect(front()).toBe(card);
  expect(JSON.stringify(profile().program)).not.toBe(was);
  await press('toast-action');
  expect(JSON.stringify(profile().program)).toBe(was);
});
