import { buildSpec } from '../src/plan/view';
import { FAR, changedSpec } from '../src/plan/settings';
import { checkMeetPlan, addDays, mondayOf } from '../src/plan/rules';

// Nheil 2026-12-27: "Stay, unless the meet moves far". Changing the plan never brings a finished
// block back; a meet 4 or more weeks later may.
const START = '2026-12-07'; // a Monday
const meetIn = (weeks) => addDays(mondayOf(START), 7 * (weeks - 1) + 5);
const ORDER = { Volume: 1, Strength: 2, Peak: 3, Taper: 4 };
const rank = (w) => (w.phase === 'off' ? 0 : ORDER[w.block]);
const day = (i) => addDays(START, 7 * i + 1);
const spec = (weeks) => ({ kind: 'meet', start: START, daysPerWeek: 4, len: 75, split: true, meet: meetIn(weeks) });
const names = (w) => w.map((x) => `${x.phase === 'off' ? '*' : ''}${x.block}`);

test('days, session length and lift style never change the blocks', () => {
  for (const N of [4, 8, 12, 16, 22]) {
    const s = spec(N);
    const was = names(buildSpec(s).weeks);
    for (let i = 0; i < N; i++) {
      for (const ch of [{ daysPerWeek: 3 }, { len: 90 }, { comp: { squat: 'low', bench: 'wide', dl: 'sumo' } }, { top: true }]) {
        expect(names(buildSpec(changedSpec(s, ch, day(i))).weeks)).toEqual(was);
      }
    }
  }
});

test('moving the meet: done weeks stay, the plan fits, and no finished block comes back', () => {
  const bad = [];
  for (const N of [3, 5, 6, 8, 11, 12, 16, 19, 24]) {
    const s = spec(N);
    const before = buildSpec(s);
    for (let i = 1; i < N; i++) {
      for (let to = Math.max(i + 1, N - 6); to <= N + 6; to++) {
        const after = buildSpec(changedSpec(s, { kind: 'meet', meet: meetIn(to) }, day(i)));
        const at = `${N} weeks, week ${i + 1}, to ${to}: ${names(after.weeks.slice(i)).join(' ')}`;
        if (after.weeks.length !== to || JSON.stringify(after.weeks.slice(0, i)) !== JSON.stringify(before.weeks.slice(0, i))) bad.push(`done ${at}`);
        const r = after.weeks.slice(i).map(rank);
        // Two or three weeks later from the taper is back to Peak: a taper is 2 weeks at most.
        if (to - N < FAR && !(i === N - 1 && to - N > 1) && r[0] < rank(before.weeks[i])) bad.push(`back ${at}`);
        if (r.some((x, j) => j && x < r[j - 1])) bad.push(`order ${at}`);
        if (to - N === 0 && JSON.stringify(names(after.weeks)) !== JSON.stringify(names(before.weeks))) bad.push(`same ${at}`);
        const errs = to === N ? [] : checkMeetPlan(after, { from: i }).filter((e) => !(i === N - 1 && /no peak week before/.test(e)) && !/should be off-season/.test(e));
        if (errs.length) bad.push(`${errs.join('; ')} ${at}`);
      }
    }
  }
  expect(bad).toEqual([]);
});

test('week 7 of 16, the first Strength week: a week later is one more week of Strength', () => {
  const s = spec(16);
  const blocks = (n) => names(buildSpec(changedSpec(s, { kind: 'meet', meet: meetIn(n) }, day(6))).weeks.slice(6)).join(' ');
  const run = (a, p = 3) => [...Array(a).fill('Strength'), ...Array(p).fill('Peak'), 'Taper'].join(' ');
  expect(blocks(17)).toBe(run(7));
  expect(blocks(15)).toBe(run(5));
  expect(blocks(19)).toBe(run(9));
  expect(blocks(20)).toMatch(/^Volume/); // 4 weeks later: planned afresh
});

test('a second change keeps the blocks of the first', () => {
  const a = changedSpec(spec(16), { kind: 'meet', meet: meetIn(18) }, day(8));
  const b = changedSpec(a, { len: 60 }, day(9));
  expect(names(buildSpec(b).weeks)).toEqual(names(buildSpec(a).weeks));
});
