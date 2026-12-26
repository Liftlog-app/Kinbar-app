import { likePhone, pressAll, stop } from '../test-utils/debug';

jest.mock('expo-sqlite/kv-store', () => require('../test-utils/debug').mockStorage());
jest.mock('expo', () => ({ ...jest.requireActual('expo'), reloadAppAsync: jest.fn(async () => {}) }));
jest.setTimeout(120000);
beforeAll(likePhone);
afterAll(stop);

test('edge cases', async () => {
  await pressAll(['edge'], {}, ['e-dst']); // the tests' own time zone never changes its clocks
});
test('animations, account, notifications, inspect', async () => {
  const { D } = await pressAll(['anim', 'acct', 'fix'], { anim: 'm-up', fix: 'l-train' });
  expect(D.expo.reloadAppAsync).toHaveBeenCalled();
});
