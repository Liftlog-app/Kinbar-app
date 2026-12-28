import { likePhone, pressAll, stop } from '../test-utils/debug';

jest.mock('expo-sqlite/kv-store', () => require('../test-utils/debug').mockStorage());
jest.mock('expo', () => ({ ...jest.requireActual('expo'), reloadAppAsync: jest.fn(async () => {}) }));
jest.setTimeout(120000);
beforeAll(likePhone);
afterAll(stop);

test('every page, pop-up and setup step opens', async () => {
  const { pages, D } = await pressAll(['goto']);
  expect(Object.keys(pages)).toHaveLength(D.items.SECTIONS.find((s) => s.id === 'goto').items.filter((x) => !x.group).length);
  // The page itself, by its own name, on a sample of them.
  const at = (t) => Object.entries(pages).find(([k]) => k.endsWith(`-${t}`))[1];
  expect(at('Squat page')).toContain('lift-page');
  expect(at('Attempts')).toContain('attempts-page');
  expect(at('Meet results')).toContain('results-page');
  expect(at('Attempts, number pad')).toContain('keypad');
  expect(at('Your programs')).toContain('programs-page');
  expect(at('Number pad for a set')).toContain('keypad');
  expect(at('Meet very soon (pop-up)')).toContain('short-sheet');
  expect(at('7 Bodyweight')).toContain('step-weight');
  expect(at('Welcome back')).toContain('step-back');
  expect(at('Trial ended: no gain yet')).toContain('step-ended');
});
