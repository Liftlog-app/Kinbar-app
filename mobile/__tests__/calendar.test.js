import { createCoach } from '../src/coach';

const T0 = new Date(2026, 11, 2, 18, 0).getTime(); // Wed 2 Dec 2026, 6 pm local
const DAYS = ['pushA', 'pullA', 'legsA', 'pushB', 'pullB', 'legsB'];
const NAMES = { pushA: 'Push A', pullA: 'Pull A', legsA: 'Legs A', pushB: 'Push B', pullB: 'Pull B', legsB: 'Legs B' };
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
// A finished workout on date for day k in app week W.
const S = (date, k, W) => [`${date}_${k}`, { date, W, wk: W, s: k, dn: NAMES[k], ex: { Lift: [{ w: 100, r: 8 }] }, start: 1, end: 2, dur: 50, live: false, updated: 1 }];
const weekOf = (W, mondayDay, only = DAYS) => only.map((k, i) => S(iso(2026, 11, mondayDay + i), k, W));
const data = (sessions) => ({ profile: { start: '2026-11-16', unit: 'lb' }, sessions: Object.fromEntries(sessions) });
const coachFor = (d) => createCoach({ now: () => T0, data: d, view: { date: '2026-12-02', k: null } });

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
});
afterEach(() => jest.useRealTimers());

// Plan weeks follow the calendar (PRD scheduling, Nheil 2026-12-11; replaces "the program
// waits for you" of 2026-12-06): a day not done by the week's end is skipped, never stacked.
describe('plan weeks follow the calendar', () => {
  test('a half-done week is left behind: its missed days are skipped, not stacked', () => {
    // Week 1 all done, week 2 only Push A, then nothing until week 3 on the calendar.
    const c = coachFor(data([...weekOf(1, 16), S('2026-11-23', 'pushA', 2)]));
    expect(c.wOf('2026-12-02')).toBe(3); // the calendar says week 3
    expect(c.curW()).toBe(3); // and so does the plan
    expect(c.nextDay()).toBe('pullA'); // Up next is the next day in order after the last one done
    expect(c.prog().days.filter((d) => c.planFor(d.k, c.wkOf(3)).length)).toHaveLength(6); // still 6 days, nothing added
  });

  test('after a gap the plan is on the calendar week, not one after the last done', () => {
    const c = coachFor(data(weekOf(1, 16)));
    expect(c.curW()).toBe(3);
    expect(c.nextDay()).toBe('pushA');
  });

  test('a week finished early still moves on to the next one (as in the HTML app)', () => {
    const early = ['2026-11-30', '2026-11-30', '2026-12-01', '2026-12-01', '2026-12-02', '2026-12-02']; // all 6 by Wednesday
    const c = coachFor(data([...weekOf(1, 16), ...weekOf(2, 23), ...DAYS.map((k, i) => S(early[i], k, 3))]));
    expect(c.weekDone(3)).toBe(true);
    expect(c.curW()).toBe(4);
  });

  test('Kinbar and the HTML app agree on the week now', () => {
    const d = data([...weekOf(1, 16), S('2026-11-23', 'pushA', 2)]);
    const c = createCoach({ now: () => T0, data: d, html: true, view: { date: '2026-12-02', k: null } });
    expect(c.curW()).toBe(coachFor(d).curW());
  });
});




