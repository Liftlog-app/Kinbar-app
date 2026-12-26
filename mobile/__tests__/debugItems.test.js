import { likePhone, pressAll, stop } from '../test-utils/debug';

jest.mock('expo-sqlite/kv-store', () => require('../test-utils/debug').mockStorage());
jest.mock('expo', () => ({ ...jest.requireActual('expo'), reloadAppAsync: jest.fn(async () => {}) }));
jest.setTimeout(120000);
beforeAll(likePhone);
afterAll(stop);

test('time travel, lifters and auto-train', async () => {
  const { D } = await pressAll(['time', 'lifters', 'train'], { time: 'l-meet20', train: 'l-train' }, ['t-rest', 'l-years5']);
  // 12 weeks of auto-train went through the real coaching code: maxes and workouts are the app's.
  expect(Object.keys(D.W.world.store().get().sessions).length).toBeGreaterThan(60);
});
